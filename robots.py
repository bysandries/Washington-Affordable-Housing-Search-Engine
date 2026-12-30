"""robots.txt handling shared by the crawlers, following RFC 9309.

- 2xx: parse the rules. A page that is not a robots file (some sites answer
  every path with their HTML app) holds no rules, so everything is allowed.
- 4xx (no robots.txt, or forbidden): no restrictions.
- 5xx or no answer: treat the whole site as disallowed for now.

Python's RobotFileParser answers "disallowed" for every URL until rules are
parsed, so a missing robots.txt used to block the whole site.
"""

from urllib.parse import urlparse
from urllib.robotparser import RobotFileParser

import httpx

from config import ROBOTS_AGENT


async def fetch_robots(client: httpx.AsyncClient, url: str) -> RobotFileParser:
    parsed = urlparse(url)
    robots_url = f"{parsed.scheme}://{parsed.netloc}/robots.txt"
    rp = RobotFileParser(url=robots_url)
    try:
        resp = await client.get(robots_url, follow_redirects=True, timeout=15)
    except Exception:
        rp.disallow_all = True
        return rp
    if resp.status_code >= 500:
        rp.disallow_all = True
    elif resp.status_code >= 400:
        rp.allow_all = True
    else:
        rp.parse(resp.text.splitlines())
    return rp


def allowed(rp: RobotFileParser, url: str) -> bool:
    return rp.can_fetch(ROBOTS_AGENT, url)
