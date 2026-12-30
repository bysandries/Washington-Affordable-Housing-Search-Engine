"""Clean the website values that come in from the public datasets.

The WSHFC list's "Project Website" column is typed by hand: it holds email
addresses (leasing@company.com), stray spaces, a comma for a dot, and words
like "none provided". Seattle's data uses "0" for no website. Left as they are,
an email becomes a link to whatever the email's domain now serves.

BLOCKED_DOMAINS lists domains that once belonged to a property and now point
somewhere unrelated (an expired domain bought by someone else). They are
dropped on import so a refresh does not bring them back.
"""

import re
from urllib.parse import urlparse

BLOCKED_DOMAINS = {
    # Lapsed housing nonprofit domain; redirects to an online casino (Dec 2026).
    "spokanehousingventures.org",
    # Typo of coastmgt.com; the domain is for sale.
    "coastmgmt.com",
    # Parked; WSHFC's "www. scw.org" meant catholiccharitiescw.org.
    "scw.org",
}

EMPTY = {"", "0", "n/a", "na", "none", "none provided", "tbd", "-"}


def clean_website(raw) -> str:
    site = str(raw or "").strip()
    if site.lower() in EMPTY:
        return ""
    site = re.sub(r"^(?:https?://)+(?=https?://)", "", site, flags=re.I)  # "http://http://x"
    scheme = "http://"
    m = re.match(r"^(https?://)", site, re.I)
    if m:
        scheme, site = m.group(1).lower(), site[m.end():]
    host, _, path = site.lstrip("/").partition("/")
    if "@" in host:
        return ""  # an email address, not a website
    if re.search(r"\S\s+\S", host.strip()):
        # "www. scw.org" and "oaktrace apartments.com": joining the pieces
        # can land on someone else's domain (scw.org is parked), so drop it
        # and let `main.py orgsites` find the real site.
        return ""
    host = host.strip().replace(",", ".").strip(".").lower()
    path = re.sub(r"\s+", "", path)
    if host.lower() in EMPTY or "." not in host or not re.fullmatch(r"[a-z0-9.-]+(:\d+)?", host):
        return ""
    bare = host.removeprefix("www.")
    if any(bare == d or bare.endswith("." + d) for d in BLOCKED_DOMAINS):
        return ""
    return f"{scheme}{host}/{path}" if path else f"{scheme}{host}"


def is_blocked(url: str) -> bool:
    host = urlparse(url if "//" in url else "http://" + url).netloc.lower().removeprefix("www.")
    return any(host == d or host.endswith("." + d) for d in BLOCKED_DOMAINS)
