import asyncio
import unittest

import httpx

from robots import allowed, fetch_robots


def client_for(status: int, body: str = "") -> httpx.AsyncClient:
    def handler(request):
        return httpx.Response(status, text=body)
    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


def check(status: int, body: str = "", path: str = "/apartments") -> bool:
    async def run():
        async with client_for(status, body) as c:
            rp = await fetch_robots(c, "https://example.org/")
            return allowed(rp, "https://example.org" + path)
    return asyncio.run(run())


class RobotsTest(unittest.TestCase):
    def test_missing_robots_allows(self):
        self.assertTrue(check(404))
        self.assertTrue(check(403))

    def test_server_error_disallows(self):
        self.assertFalse(check(503))

    def test_rules_are_followed(self):
        body = "User-agent: WAHousingSearch\nDisallow: /apartments\n\nUser-agent: *\nDisallow:\n"
        self.assertFalse(check(200, body))
        self.assertTrue(check(200, body, "/about"))
        self.assertFalse(check(200, "User-agent: *\nDisallow: /\n"))

    def test_html_instead_of_robots_allows(self):
        self.assertTrue(check(200, "<!doctype html><html><body>app</body></html>"))


if __name__ == "__main__":
    unittest.main()
