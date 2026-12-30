"""Scrape property websites for publicly posted MFTE/MHA/affordable-unit info.

For each affordable building (MFTE / IZ / MHA), fetch its website's homepage
plus a few likely subpages (affordable housing, floor plans, leasing) and
record which programs the site mentions, whether a waitlist is mentioned,
any AMI percentages posted, and a text snippet around the most relevant
mention. Read-only, robots.txt-aware, throttled — no forms, no contact.
"""

import asyncio
import re
from dataclasses import dataclass
from datetime import datetime, timezone
from urllib.parse import urljoin, urlparse

import httpx
from bs4 import BeautifulSoup
from rich.console import Console
from rich.progress import Progress, SpinnerColumn, TextColumn

import db
from config import HEADERS, REQUEST_DELAY, REQUEST_TIMEOUT, SCRAPE_CONCURRENCY, SKIP_DOMAINS
from robots import allowed as robots_allowed, fetch_robots
from models import AffordablePageInfo
from scrapers.property_scraper import _fetch_html_playwright, _is_bot_wall, _is_js_shell

console = Console()

LINK_KEYWORDS = re.compile(
    r"afford|mfte|mha|income|floor.?plan|pricing|avail|leas|resident|apply",
    re.IGNORECASE,
)
MFTE_RE = re.compile(r"\bmfte\b|multi.?family tax exemption", re.IGNORECASE)
MHA_RE = re.compile(r"\bmha\b|mandatory housing affordability", re.IGNORECASE)
AFFORDABLE_RE = re.compile(r"affordable housing|income.?restricted|income.?qualified", re.IGNORECASE)
WAITLIST_RE = re.compile(r"wait.?list", re.IGNORECASE)
AMI_RE = re.compile(r"(\d{2,3})\s*%\s*(?:of\s+)?(?:the\s+)?(?:area\s+median(?:\s+income)?|ami)", re.IGNORECASE)
SNIPPET_RE = re.compile(
    r"\bmfte\b|\bmha\b|multi.?family tax exemption|mandatory housing affordability|"
    r"affordable housing|income.?restricted|wait.?list",
    re.IGNORECASE,
)

MAX_SUBPAGES = 4


def _clean_url(url: str) -> str | None:
    url = (url or "").strip()
    if not url:
        return None
    if not url.startswith(("http://", "https://")):
        url = "https://" + url
    return url


_ROBOTS: dict[str, asyncio.Task] = {}


async def _robots_allowed(client: httpx.AsyncClient, url: str) -> bool:
    host = urlparse(url).netloc
    if host not in _ROBOTS:
        _ROBOTS[host] = asyncio.ensure_future(fetch_robots(client, url))
    return robots_allowed(await _ROBOTS[host], url)


class Blocked(Exception):
    """The site answered with a bot-protection page even in a real browser."""


class HTTPError(Exception):
    def __init__(self, status: int):
        super().__init__(f"HTTP {status}")
        self.status = status


@dataclass
class Page:
    url: str
    html: str
    content_type: str


# Several buildings often share one website (a phase I and II, or a company
# page). Fetch each URL once per run instead of once per building, which is
# also what tripped the 429 rate limits.
_PAGE_CACHE: dict[str, asyncio.Task] = {}


def _is_aggregator(url: str) -> bool:
    host = urlparse(url).netloc.lower()
    return any(host == d or host.endswith("." + d) for d in SKIP_DOMAINS)


async def _get_once(client: httpx.AsyncClient, url: str) -> Page:
    try:
        resp = await client.get(url)
    except httpx.ConnectError as e:
        # An expired or mismatched certificate on an old domain that now only
        # redirects elsewhere: plain HTTP follows the redirect to the new site,
        # which is verified as usual. Never sends anything but a GET.
        msg = str(e).upper()
        if url.startswith("https://") and ("CERTIFICATE" in msg or "SSL" in msg):
            resp = await client.get("http://" + url[len("https://"):])
        else:
            raise
    if resp.headers.get("x-vercel-mitigated") == "challenge" or "sgcaptcha" in resp.text[:2000]:
        raise Blocked()  # Vercel / SiteGround bot check, not a rate limit
    if resp.status_code == 429:
        wait = min(int(resp.headers.get("retry-after", "20") or 20), 60)
        await asyncio.sleep(wait)
        resp = await client.get(url)
    ctype = resp.headers.get("content-type", "")
    if resp.status_code in (403, 503) or (resp.status_code == 200 and "html" in ctype and _is_js_shell(resp.text)):
        if resp.status_code != 200 or _is_bot_wall(resp.text):
            html, final = await _fetch_html_playwright(url)
            if html and not _is_bot_wall(html):
                return Page(final, html, "text/html")
            raise Blocked()
    if resp.status_code >= 400:
        raise HTTPError(resp.status_code)
    return Page(str(resp.url), resp.text, ctype)


async def _get(client: httpx.AsyncClient, url: str) -> Page:
    task = _PAGE_CACHE.get(url)
    if task is None:
        task = _PAGE_CACHE[url] = asyncio.ensure_future(_get_once(client, url))
    return await task


def _analyze(text: str) -> dict:
    return {
        "mfte": bool(MFTE_RE.search(text)),
        "mha": bool(MHA_RE.search(text)),
        "affordable": bool(AFFORDABLE_RE.search(text)),
        "waitlist": bool(WAITLIST_RE.search(text)),
        "amis": sorted({int(m) for m in AMI_RE.findall(text) if 20 <= int(m) <= 120}),
    }


def _snippet(text: str) -> str:
    m = SNIPPET_RE.search(text)
    if not m:
        return ""
    start = max(0, m.start() - 200)
    chunk = text[start:m.end() + 300]
    return re.sub(r"\s+", " ", chunk).strip()[:500]


async def _scrape_building(client: httpx.AsyncClient, sem: asyncio.Semaphore, b) -> AffordablePageInfo:
    now = datetime.now(timezone.utc).isoformat()
    # Prefer the building's own site over a listing aggregator: aggregators
    # forbid automated access and block it, and they rarely say anything about
    # the affordable program anyway.
    choices = [u for u in (_clean_url(b["website"]), _clean_url(b["prop_website"])) if u]
    website = next((u for u in choices if not _is_aggregator(u)), choices[0] if choices else None)

    def result(**kw):
        base = dict(
            building_id=b["id"], property_id=b["property_id"],
            building_name=b["building_name"], website=website or "",
            pages_checked=0, mentions_mfte=False, mentions_mha=False,
            mentions_affordable=False, has_waitlist_mention=False,
            ami_mentions="", info_url="", snippet="", status="ok", scraped_at=now,
        )
        base.update(kw)
        return AffordablePageInfo(**base)

    if not website:
        return result(status="no_website")
    if _is_aggregator(website):
        return result(status="skipped: listing site")

    async with sem:
        try:
            if not await _robots_allowed(client, website):
                return result(status="robots_disallowed")

            page = await _get(client, website)
            soup = BeautifulSoup(page.html, "html.parser")
            base_url = page.url
            host = urlparse(base_url).netloc

            # candidate subpages: same-site links whose href/text look relevant
            candidates, seen = [], {base_url}
            for a in soup.find_all("a", href=True):
                href = urljoin(base_url, a["href"].split("#")[0])
                if href in seen or urlparse(href).netloc != host:
                    continue
                if LINK_KEYWORDS.search(a["href"]) or LINK_KEYWORDS.search(a.get_text(" ", strip=True)):
                    seen.add(href)
                    candidates.append(href)
                if len(candidates) >= MAX_SUBPAGES:
                    break

            pages = [(base_url, soup.get_text(" ", strip=True))]
            for url in candidates:
                await asyncio.sleep(REQUEST_DELAY)
                try:
                    sub = await _get(client, url)
                    if "html" in sub.content_type:
                        pages.append((url, BeautifulSoup(sub.html, "html.parser").get_text(" ", strip=True)))
                except Exception:
                    continue

            merged = result(pages_checked=len(pages))
            best_url, best_snippet, amis = "", "", set()
            for url, text in pages:
                sig = _analyze(text)
                merged.mentions_mfte |= sig["mfte"]
                merged.mentions_mha |= sig["mha"]
                merged.mentions_affordable |= sig["affordable"]
                merged.has_waitlist_mention |= sig["waitlist"]
                amis.update(sig["amis"])
                if not best_snippet and (sig["mfte"] or sig["mha"] or sig["affordable"] or sig["waitlist"]):
                    best_url, best_snippet = url, _snippet(text)
            merged.ami_mentions = ", ".join(str(a) for a in sorted(amis))
            merged.info_url = best_url
            merged.snippet = best_snippet
            return merged
        except Blocked:
            return result(status="blocked: bot protection")
        except HTTPError as e:
            return result(status=f"error: HTTP {e.status}")
        except Exception as e:
            return result(status=f"error: {type(e).__name__}")
        finally:
            await asyncio.sleep(REQUEST_DELAY)


async def _run_async(limit: int | None) -> list[AffordablePageInfo]:
    with db.db_conn() as conn:
        buildings = conn.execute(
            """
            SELECT ab.*, COALESCE(p.website_discovered, p.website, '') AS prop_website
            FROM affordable_buildings ab
            LEFT JOIN properties p ON p.id = ab.property_id
            ORDER BY ab.id
            """
        ).fetchall()
    if limit:
        buildings = buildings[:limit]

    sem = asyncio.Semaphore(SCRAPE_CONCURRENCY)
    async with httpx.AsyncClient(
        timeout=REQUEST_TIMEOUT, headers=HEADERS, follow_redirects=True
    ) as client:
        with Progress(
            SpinnerColumn(), TextColumn("[progress.description]{task.description}"), console=console
        ) as progress:
            task = progress.add_task(f"Scraping {len(buildings)} building sites...", total=None)
            done = 0

            async def wrapped(b):
                nonlocal done
                r = await _scrape_building(client, sem, b)
                done += 1
                progress.update(task, description=f"Scraped {done}/{len(buildings)} building sites")
                return r

            return await asyncio.gather(*(wrapped(b) for b in buildings))


def run(limit: int | None = None) -> None:
    db.init_db()
    rows = asyncio.run(_run_async(limit))

    with db.db_conn() as conn:
        kept = db.replace_affordable_page_info(conn, rows)

    from collections import Counter
    for status, n in Counter(r.status for r in rows if r.status != "ok").most_common():
        console.print(f"  {status}: {n}")
    if kept:
        console.print(f"  kept the last good result for {kept} of those")
    ok = sum(1 for r in rows if r.status == "ok")
    mha = sum(1 for r in rows if r.mentions_mha)
    mfte = sum(1 for r in rows if r.mentions_mfte)
    waitlist = sum(1 for r in rows if r.has_waitlist_mention)
    console.print(
        f"[bold green]Done.[/] {len(rows)} buildings checked ({ok} ok). "
        f"Mentions — MFTE: {mfte}  |  MHA: {mha}  |  waitlist: {waitlist}"
    )
