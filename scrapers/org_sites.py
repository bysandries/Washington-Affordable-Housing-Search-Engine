"""Find websites for properties that have none, without a web search engine.

Two open sources, both matched conservatively and checked before anything is
saved:

1. OpenStreetMap. Buildings in Washington that carry a `website` tag, matched
   to our properties by street address, or by name within 400 m.
2. Management company sites. Most properties without a website list a
   management company or nonprofit (WSHFC's "owner_management"). Each one in
   scrapers/management_sites.json is read through its sitemap and its property
   listing pages, and a link whose text or URL names the building is a
   candidate.

A candidate is kept only when the page itself names the building and shows
its street number or city. Results go to properties.website_discovered,
which the importers never overwrite. Read-only, robots.txt-aware, throttled
per site.
"""

import asyncio
import json
import math
import re
import time
from collections import defaultdict
from difflib import SequenceMatcher
from pathlib import Path
from urllib.parse import urljoin, urlparse
from xml.etree import ElementTree

import httpx
from bs4 import BeautifulSoup
from rich.console import Console

import db
from config import HEADERS, REQUEST_DELAY, REQUEST_TIMEOUT, ROBOTS_AGENT, USER_AGENT
from robots import allowed as robots_allowed, fetch_robots
from config import SKIP_DOMAINS
from scrapers.property_scraper import _is_bot_wall
from websites import is_blocked

console = Console()

SITES_FILE = Path(__file__).with_name("management_sites.json")
OVERPASS_URL = "https://overpass-api.de/api/interpreter"
OVERPASS_QUERY = """
[out:json][timeout:600];
area["ISO3166-2"="US-WA"][admin_level=4]->.wa;
(
  nwr(area.wa)["website"]["addr:housenumber"];
  nwr(area.wa)["contact:website"]["addr:housenumber"];
  nwr(area.wa)["website"]["building"~"apartments|residential|retirement|dormitory"];
  nwr(area.wa)["website"]["amenity"="social_facility"];
);
out center tags;
"""

MAX_SITEMAPS = 40
MAX_LIST_PAGES = 30
MAX_RENDERED = 6
# Off-site links on a company page that are never a building's own website.
EXTERNAL_SKIP_RE = re.compile(
    r"facebook|instagram|twitter|x\.com|linkedin|youtube|tiktok|pinterest|google|apple\.com|"
    r"g5marketingcloud|cloudinary|rentcafe\.com$|appfolio\.com$|apartments\.com|zillow|"
    r"hud\.gov|wa\.gov|seattle\.gov|equalhousing|w3\.org|wordpress|squarespace|wix",
    re.IGNORECASE,
)
LIST_LINK_RE = re.compile(
    r"propert|communit|housing|locat|apartment|find|portfolio|residen|senior|famil|our-|building|rent",
    re.IGNORECASE,
)
SKIP_URL_RE = re.compile(
    r"\.(pdf|jpe?g|png|gif|svg|webp|docx?|xlsx?|zip|mp4)(\?|$)|/(wp-content|tag|category|author|feed)/|"
    # WordPress attachment pages (an image's own page): ".../banner-scaled/"
    r"(-scaled|-\d+x\d+|[-_](jpe?g|png|webp))/?$|/attachment/",
    re.IGNORECASE,
)
# Parked or resold domains: never link to these, whatever page they claim to be.
PARKED_RE = re.compile(
    r"hugedomains|afternic|sedo\.com|dan\.com|godaddy|gcd\.com|domains\.atom|parkingcrew|bodis|"
    r"casino|\.bet\b|betting|slot|/lander\b", re.IGNORECASE,
)

GENERIC = {
    "the", "apartments", "apartment", "apts", "apt", "homes", "home", "housing", "senior",
    "seniors", "llc", "lp", "lllp", "i", "ii", "iii", "iv", "v", "phase", "at", "of", "and",
    "a", "an", "on", "in", "residences", "residence", "community", "communities", "village",
    "court", "place", "house", "manor", "plaza", "park", "terrace", "commons", "gardens",
    "garden", "estates", "family", "families", "townhomes", "units", "project",
}
NUM_WORDS = {"1": "one", "2": "two", "3": "three", "4": "four", "5": "five"}


def norm_name(s: str) -> str:
    s = re.sub(r"[‘’']", "", (s or "").lower())
    s = re.sub(r"\s*\(.*?\)", " ", s)
    s = re.sub(r"[^a-z0-9]+", " ", s)
    toks = [t for t in s.split() if t not in {"the", "apartments", "apartment", "apts", "llc", "lp", "lllp"}]
    return " ".join(toks)


def key_tokens(s: str) -> set[str]:
    return {t for t in norm_name(s).split() if t not in GENERIC and len(t) > 1}


def name_score(name: str, text: str) -> float:
    a, b = norm_name(name), norm_name(text)
    if not a or not b:
        return 0.0
    ratio = SequenceMatcher(None, a, b).ratio()
    ka, kb = key_tokens(name), set(b.split())
    if len(ka) >= 2 and ka <= kb and len(b.split()) <= len(a.split()) + 4:
        ratio = max(ratio, 0.9)
    return ratio


GENERIC_LINK_RE = re.compile(
    r"^(visit|view|learn|more|details|website|see|go|explore|read|click|property|community|"
    r"apply|info|\W)+", re.IGNORECASE,
)


def _card(a) -> tuple[str, str]:
    """The heading and text of the listing card around a link, for cards whose
    link just says "Visit Property"."""
    node = a
    for _ in range(5):
        node = node.parent
        if node is None or node.name in ("body", "html"):
            break
        text = node.get_text(" ", strip=True)
        if len(text) > 600:
            break
        head = node.find(["h1", "h2", "h3", "h4", "h5", "h6"]) or node.find(
            class_=re.compile(r"(name|title)", re.I)
        )
        if head and head.get_text(strip=True):
            return head.get_text(" ", strip=True)[:120], text
    return "", ""


def _digits(s: str) -> str:
    return re.sub(r"\D", "", s or "")


def link_score(prop, url: str, link: dict) -> float:
    name = prop["building_name"]
    text = link["text"] if not GENERIC_LINK_RE.fullmatch(link["text"] or "") else ""
    best = max(
        name_score(name, text),
        name_score(name, link["heading"]),
        name_score(name, slug_text(url)),
    )
    # A building's own domain is often just its name: liveatfoo.com, foo-apts.com
    compact = "".join(sorted(key_tokens(name), key=norm_name(name).split().index))
    host = _domain(url).split(".")[0].replace("-", "")
    if len(compact) >= 6 and compact in host and urlparse(url).path.strip("/") == "":
        best = max(best, 0.88)
    # The card shows the building's phone number.
    phone = _digits(prop.get("phone"))[-10:]
    if len(phone) == 10 and phone in _digits(link["card"]):
        best = max(best, 0.95)
    return best


def slug_text(url: str) -> str:
    path = urlparse(url).path.rstrip("/")
    last = path.rsplit("/", 1)[-1]
    last = re.sub(r"\.(html?|php|aspx?)$", "", last)
    return re.sub(r"[-_+]+", " ", last)


def house_number(address: str) -> str | None:
    m = re.match(r"\s*(\d+)", address or "")
    return m.group(1) if m else None


def _domain(url: str) -> str:
    return urlparse(url).netloc.lower().removeprefix("www.")


# --------------------------------------------------------------------------- OSM

ABBR = {
    "street": "st", "avenue": "ave", "av": "ave", "boulevard": "blvd", "road": "rd",
    "drive": "dr", "place": "pl", "court": "ct", "lane": "ln", "north": "n", "south": "s",
    "east": "e", "west": "w", "northeast": "ne", "northwest": "nw", "southeast": "se",
    "southwest": "sw", "highway": "hwy", "terrace": "ter", "parkway": "pkwy", "circle": "cir",
}


def _norm_street(s: str) -> str:
    toks = [ABBR.get(t, t) for t in re.sub(r"[^\w\s]", " ", (s or "").lower()).split()]
    return " ".join(re.sub(r"(\d+)(st|nd|rd|th)$", r"\1", t) for t in toks)


def _osm_candidates(elements: list, props: list) -> dict[int, list[str]]:
    by_addr, points = defaultdict(list), []
    for e in elements:
        t = e.get("tags", {})
        site = t.get("website") or t.get("contact:website")
        if not site or not t.get("name"):
            continue
        if t.get("shop") or t.get("office") or t.get("amenity") not in (None, "social_facility"):
            continue  # a business at the same address is not the building
        if t.get("leisure") or t.get("tourism") or t.get("landuse") not in (None, "residential"):
            continue  # a park or garden that shares the name
        if not (t.get("building") or t.get("amenity") == "social_facility" or t.get("residential")):
            continue
        lat = e.get("lat") or e.get("center", {}).get("lat")
        lon = e.get("lon") or e.get("center", {}).get("lon")
        if t.get("addr:housenumber"):
            hn = re.split(r"[;\-]", t["addr:housenumber"])[0].strip()
            by_addr[(hn, _norm_street(t.get("addr:street", "")))].append((t["name"], site))
        if lat:
            points.append((lat, lon, t["name"], site))

    out = defaultdict(list)
    for p in props:
        addr = _norm_street((p["address"] or "").split(",")[0])
        m = re.match(r"(\d+)\s+(.*)", addr)
        if m:
            for name, site in by_addr.get((m.group(1), m.group(2)), []):
                if name_score(p["building_name"], name) >= 0.75:
                    out[p["id"]].append(site)
        if p["lat"] and p["long"]:
            for lat, lon, name, site in points:
                d = math.hypot((lat - p["lat"]) * 111_000,
                               (lon - p["long"]) * 111_000 * math.cos(math.radians(p["lat"])))
                if d <= 400 and name_score(p["building_name"], name) >= 0.85:
                    out[p["id"]].append(site)
    return out


OVERPASS_MIRRORS = (OVERPASS_URL, "https://overpass.private.coffee/api/interpreter")
OSM_CACHE = Path(__file__).resolve().parent.parent / "output" / "osm_wa_websites.json"
OSM_CACHE_DAYS = 7


async def _fetch_osm(client: httpx.AsyncClient) -> list:
    """Washington features with a website, from Overpass; cached for a week
    because the query is large and the public servers are shared."""
    if OSM_CACHE.exists() and time.time() - OSM_CACHE.stat().st_mtime < OSM_CACHE_DAYS * 86400:
        return json.loads(OSM_CACHE.read_text()).get("elements", [])
    # Overpass answers 406 to browser-style User-Agents; use a plain one.
    headers = {"User-Agent": f"{ROBOTS_AGENT}/1.0 (open data matching)"}
    for url in OVERPASS_MIRRORS:
        try:
            resp = await client.post(url, data={"data": OVERPASS_QUERY}, headers=headers, timeout=700)
            resp.raise_for_status()
            data = resp.json()
        except Exception as e:
            console.print(f"[yellow]OpenStreetMap query failed at {url}: {e}[/]")
            continue
        OSM_CACHE.parent.mkdir(exist_ok=True)
        OSM_CACHE.write_text(json.dumps(data))
        return data.get("elements", [])
    return []


# ---------------------------------------------------------------- company sites

class Site:
    """One management company site: polite fetching plus the links it lists."""

    def __init__(self, client: httpx.AsyncClient, domain: str, browser: "Browser | None" = None):
        self.client = client
        domain, _, path = domain.partition("/")
        self.domain = domain
        self.start_pages = ["/" + path] if path else []
        self.browser = browser
        self.external: dict[str, dict] = {}  # off-site url -> {text, heading, card}
        self.base: str | None = None
        self.robots = None
        self.links: dict[str, dict] = {}  # url -> {text, heading, card}
        self.pages: dict[str, str] = {}  # url -> visible text, for listing pages
        self.lock = asyncio.Lock()

    async def get(self, url: str) -> httpx.Response | None:
        if self.robots and not robots_allowed(self.robots, url):
            return None
        async with self.lock:
            await asyncio.sleep(REQUEST_DELAY)
            try:
                resp = await self.client.get(url)
            except Exception:
                return None
        if resp.status_code != 200 or PARKED_RE.search(str(resp.url)):
            return None
        return resp

    async def open(self) -> bool:
        for host in (f"https://www.{self.domain}", f"https://{self.domain}"):
            try:
                resp = await self.client.get(host + "/")
            except Exception:
                continue
            if resp.status_code == 200 and not PARKED_RE.search(str(resp.url)):
                u = urlparse(str(resp.url))
                self.base = f"{u.scheme}://{u.netloc}"
                break
        if not self.base:
            return False
        self.robots = await fetch_robots(self.client, self.base + "/")
        if self.robots.disallow_all:
            return False
        self.sitemaps = list(self.robots.site_maps() or [])
        return True

    def _same_site(self, url: str) -> bool:
        return _domain(url).endswith(self.domain)

    async def read_sitemaps(self) -> None:
        queue = list(self.sitemaps) or [
            self.base + p for p in ("/sitemap.xml", "/sitemap_index.xml", "/wp-sitemap.xml")
        ]
        seen = set()
        while queue and len(seen) < MAX_SITEMAPS:
            sm = queue.pop(0)
            if sm in seen:
                continue
            seen.add(sm)
            resp = await self.get(sm)
            if not resp or "<" not in resp.text[:200]:
                continue
            try:
                root = ElementTree.fromstring(resp.content)
            except ElementTree.ParseError:
                continue
            for loc in root.iter():
                if not loc.tag.endswith("loc") or not loc.text:
                    continue
                url = loc.text.strip().split("#")[0]
                if root.tag.endswith("sitemapindex"):
                    if not re.search(r"post-sitemap|blog|news|event|tag|category|author|product|image", url):
                        queue.append(url)
                elif self._same_site(url) and not SKIP_URL_RE.search(url):
                    self.links.setdefault(url, {"text": "", "heading": "", "card": ""})

    def _collect(self, page_url: str, html: str, depth: dict, queue: list) -> int:
        soup = BeautifulSoup(html, "html.parser")
        self.pages[page_url] = soup.get_text(" ", strip=True)
        n = 0
        for a in soup.find_all("a", href=True):
            href = urljoin(page_url, a["href"].split("#")[0])
            if not href.startswith("http") or SKIP_URL_RE.search(href) or PARKED_RE.search(href):
                continue
            text = a.get_text(" ", strip=True) or (a.get("aria-label") or a.get("title") or "")
            heading, card = _card(a)
            link = {"text": text[:120], "heading": heading, "card": card}
            n += 1
            if not self._same_site(href):
                # A building's own domain, linked from the company's list.
                if not EXTERNAL_SKIP_RE.search(_domain(href)):
                    self._keep(self.external, href, link)
                continue
            self._keep(self.links, href, link)
            if depth[page_url] < 2 and href not in depth and (
                LIST_LINK_RE.search(urlparse(href).path) or LIST_LINK_RE.search(text)
            ):
                depth[href] = depth[page_url] + 1
                queue.append(href)
        return n

    @staticmethod
    def _keep(store: dict, href: str, link: dict) -> None:
        old = store.get(href)
        if not old or len(link["heading"] + link["text"]) > len(old["heading"] + old["text"]):
            store[href] = link

    async def read_listing_pages(self) -> None:
        queue, seen = [self.base + "/"], set()
        depth = {self.base + "/": 0}
        rendered = 0
        # Start pages from management_sites.json, e.g. a finder filtered to
        # Washington. They are drawn by JavaScript, so always use the browser.
        for start in self.start_pages:
            url = self.base + start
            html = await self.browser.render(url) if self.browser else None
            if html:
                depth[url] = 1
                self._collect(url, html, depth, queue)
        while queue and len(seen) < MAX_LIST_PAGES:
            url = queue.pop(0)
            if url in seen:
                continue
            seen.add(url)
            resp = await self.get(url)
            if not resp or "html" not in resp.headers.get("content-type", ""):
                continue
            page_url = str(resp.url)
            depth.setdefault(page_url, depth[url])
            links = self._collect(page_url, resp.text, depth, queue)
            # Property finders are often drawn by JavaScript: the HTML has a
            # handful of links and the list arrives later. Load those pages in
            # the browser, once each, a few per site.
            if (
                self.browser and rendered < MAX_RENDERED and links < 40
                and (depth[page_url] > 0 or LIST_LINK_RE.search(urlparse(page_url).path))
            ):
                rendered += 1
                html = await self.browser.render(page_url)
                if html:
                    self._collect(page_url, html, depth, queue)

    async def verify(self, url: str, prop) -> bool:
        text = self.pages.get(url)
        if text is None:
            if self._same_site(url):
                resp = await self.get(url)
            else:
                resp = await _get_external(self.client, url)
            if not resp or "html" not in resp.headers.get("content-type", ""):
                return False
            text = BeautifulSoup(resp.text, "html.parser").get_text(" ", strip=True)
        return _page_names(text, prop)


async def _get_external(client: httpx.AsyncClient, url: str) -> httpx.Response | None:
    """Fetch a building's own site once, honouring that site's robots.txt."""
    if not robots_allowed(await fetch_robots(client, url), url):
        return None
    await asyncio.sleep(REQUEST_DELAY)
    try:
        resp = await client.get(url)
    except Exception:
        return None
    if resp.status_code != 200 or PARKED_RE.search(str(resp.url)):
        return None
    return resp


class Browser:
    """One shared headless Chromium for pages that need JavaScript. It sends
    the crawler's own User-Agent; a page that shows a bot check is dropped."""

    def __init__(self):
        self._pw = self._browser = None
        self._sem = asyncio.Semaphore(2)

    async def __aenter__(self):
        try:
            from playwright.async_api import async_playwright
            self._pw = await async_playwright().start()
            self._browser = await self._pw.chromium.launch(headless=True)
        except Exception as e:
            console.print(f"[yellow]Browser unavailable, skipping JavaScript pages: {e}[/]")
            self._browser = None
        return self

    async def __aexit__(self, *exc):
        if self._browser:
            await self._browser.close()
        if self._pw:
            await self._pw.stop()

    async def render(self, url: str) -> str | None:
        if not self._browser:
            return None
        async with self._sem:
            page = await self._browser.new_page(user_agent=USER_AGENT, extra_http_headers=HEADERS)
            try:
                await page.goto(url, wait_until="domcontentloaded", timeout=45000)
                try:
                    await page.wait_for_load_state("networkidle", timeout=15000)
                except Exception:
                    pass
                html = await page.content()
            except Exception:
                return None
            finally:
                await page.close()
        return None if _is_bot_wall(html) else html


def _page_names(text: str, prop, need_number: bool = False) -> bool:
    """The page names the building and shows its street number (or, unless
    need_number, its city)."""
    low = norm_name(text)
    name = norm_name(prop["building_name"])
    keys = key_tokens(prop["building_name"])
    named = bool(name) and (f" {name} " in f" {low} " or (len(keys) >= 2 and keys <= set(low.split())))
    if not named:
        return False
    hn = house_number(prop["address"])
    city = (prop["city"] or "").lower()
    if hn and re.search(rf"\b{hn}\b", text):
        return True
    return not need_number and bool(city) and city in text.lower()


async def _discover_company(client, domain: str, props: list, browser=None) -> dict[int, str]:
    site = Site(client, domain, browser)
    if not await site.open():
        console.print(f"[yellow]  {domain}: unreachable[/]")
        return {}
    await site.read_sitemaps()
    await site.read_listing_pages()

    found = {}
    for p in props:
        scored = []
        for url, link in [*site.links.items(), *site.external.items()]:
            s = link_score(p, url, link)
            if s >= 0.85:
                scored.append((s, url))
        for _, url in sorted(scored, reverse=True)[:3]:
            if await site.verify(url, p):
                found[p["id"]] = url
                break
        else:
            # Some housing authorities list every building on one page with no
            # page of its own; that page is still the best place to send people.
            for url, text in site.pages.items():
                if url.rstrip("/") != site.base and _page_names(text, p, need_number=True):
                    found[p["id"]] = url
                    break
    console.print(
        f"  {domain}: {len(site.links)} links, {len(site.external)} off-site, "
        f"matched {len(found)}/{len(props)}"
    )
    return found


def _is_aggregator(url: str) -> bool:
    host = _domain(url)
    return any(host == d or host.endswith("." + d) for d in SKIP_DOMAINS)


def _is_company_home(website: str, company_domains: list[str]) -> bool:
    if not website:
        return False
    u = urlparse(website if "//" in website else "https://" + website)
    host = u.netloc.lower().removeprefix("www.")
    roots = {d.partition("/")[0] for d in company_domains}
    return host in roots and u.path.strip("/").lower() in ("", "home", "index.html", "future-tenants")


def _own_domain(website: str) -> str | None:
    """The domain of a broken website, worth searching for the moved page."""
    if not website or _is_aggregator(website) or is_blocked(website):
        return None
    host = _domain(website if "//" in website else "https://" + website)
    return host or None


async def _works_now(client: httpx.AsyncClient, url: str) -> bool:
    """A website marked unreachable earlier may only have been down that day."""
    url = url if "//" in url else "https://" + url
    for attempt in (url, url.replace("https://", "http://", 1)):
        try:
            resp = await client.get(attempt)
        except Exception:
            continue
        if resp.status_code < 400 and not PARKED_RE.search(str(resp.url)):
            return True
        if resp.status_code in (403, 429, 503):
            return True  # up, just refusing automated requests
    return False


async def _drop_working(client: httpx.AsyncClient, props: list) -> tuple[list, list]:
    """Split off properties whose own website loads now: keep that website."""
    sem = asyncio.Semaphore(8)

    async def check(p):
        site = p["website"]
        if not site or p.get("generic") or _is_aggregator(site) or is_blocked(site):
            return False
        async with sem:
            return await _works_now(client, site)

    flags = await asyncio.gather(*(check(p) for p in props))
    return [p for p, ok in zip(props, flags) if not ok], [p for p, ok in zip(props, flags) if ok]


async def _run_async(
    props: list, use_osm: bool, use_companies: bool = True
) -> tuple[dict[int, tuple[str, str]], list]:
    sites = json.loads(SITES_FILE.read_text())
    results: dict[int, tuple[str, str]] = {}
    async with httpx.AsyncClient(
        timeout=REQUEST_TIMEOUT, headers=HEADERS, follow_redirects=True
    ) as client, Browser() as browser:
        props, working = await _drop_working(client, props)
        if working:
            console.print(f"{len(working)} websites marked unreachable load again; keeping them")
        if use_osm:
            elements = await _fetch_osm(client)
            by_id = {p["id"]: p for p in props}
            for pid, cands in _osm_candidates(elements, props).items():
                for url in dict.fromkeys(cands):
                    url = url if url.startswith("http") else "https://" + url
                    if PARKED_RE.search(url) or _is_aggregator(url):
                        continue
                    if _domain(url).endswith(".gov") and "housing" not in url.lower():
                        continue  # a city page about a park or hub of the same name
                    resp = await _get_external(client, url)
                    if resp and _page_names(BeautifulSoup(resp.text, "html.parser").get_text(" ", strip=True), by_id[pid]):
                        results[pid] = (str(resp.url), "osm")
                        break
            console.print(f"OpenStreetMap: {len(results)} matches")

        by_domain = defaultdict(list)
        for p in props if use_companies else []:
            if p["id"] in results:
                continue
            domains = list(sites.get(p["owner_management"] or "", []))
            own = _own_domain(p["website"])
            if own and own not in domains:
                domains.insert(0, own)
            for d in domains:
                by_domain[d].append(p)
        sem = asyncio.Semaphore(8)

        async def one(domain, plist):
            async with sem:
                try:
                    return await _discover_company(client, domain, plist, browser)
                except Exception as e:
                    console.print(f"[yellow]  {domain}: {type(e).__name__}[/]")
                    return {}

        for found in await asyncio.gather(*(one(d, pl) for d, pl in by_domain.items())):
            for pid, url in found.items():
                results.setdefault(pid, (url, "company"))
    return results, working


def run(use_osm: bool = True, redo: bool = False, use_companies: bool = True) -> None:
    """Find a website for every property that has none, or whose website is
    unreachable or only a listing-site page. Properties already matched are
    left alone unless `redo`."""
    db.init_db()
    with db.db_conn() as conn:
        rows = conn.execute(
            "SELECT id, building_name, address, city, owner_management, phone, lat, long, "
            "IFNULL(website,'') AS website, IFNULL(website_status,'') AS website_status, "
            "IFNULL(website_discovered,'') AS website_discovered FROM properties"
        ).fetchall()
    sites = json.loads(SITES_FILE.read_text())
    props = []
    for r in map(dict, rows):
        site = r["website"]
        needs = not site or is_blocked(site) or _is_aggregator(site) or r["website_status"] == "unreachable"
        # Just the management company's home page: the building's own page on
        # that site is more useful. The home page stays if none is found.
        r["generic"] = _is_company_home(site, sites.get(r["owner_management"] or "", []))
        if (needs or r["generic"]) and (redo or not r["website_discovered"]):
            props.append(r)
    console.print(f"[cyan]Finding websites for {len(props)} properties with none that works...[/]")
    results, working = asyncio.run(_run_async(props, use_osm, use_companies))
    with db.db_conn() as conn:
        conn.executemany(
            "UPDATE properties SET website_status='ok', website_discovered=NULL WHERE id=?",
            [(p["id"],) for p in working],
        )
        if redo:
            conn.executemany(
                "UPDATE properties SET website_discovered=NULL WHERE id=?",
                [(p["id"],) for p in props if p["id"] not in results],
            )
        for pid, (url, _src) in results.items():
            db.update_website_discovery(conn, pid, url, "ok")
    osm = sum(1 for _, s in results.values() if s == "osm")
    console.print(
        f"[bold green]Found {len(results)} websites[/] "
        f"({osm} from OpenStreetMap, {len(results) - osm} from management company sites)."
    )
