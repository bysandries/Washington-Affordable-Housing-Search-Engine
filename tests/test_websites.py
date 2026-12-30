import unittest

from websites import clean_website, is_blocked


class CleanWebsiteTest(unittest.TestCase):
    def test_keeps_ordinary_sites(self):
        self.assertEqual(clean_website("www.example.org"), "http://www.example.org")
        self.assertEqual(clean_website("https://Example.org/a/b"), "https://example.org/a/b")

    def test_drops_placeholders(self):
        for raw in (None, "", "0", "N/A", "none provided", "http://none provided"):
            self.assertEqual(clean_website(raw), "", raw)

    def test_drops_email_addresses(self):
        self.assertEqual(clean_website("http://leasing@example.com"), "")
        self.assertEqual(clean_website("http://www.office@example.com"), "")

    def test_fixes_typing_slips(self):
        self.assertEqual(clean_website("http://vintageatlakewood,com"), "http://vintageatlakewood.com")
        self.assertEqual(clean_website("http://oaktrace apartments.com"), "")
        self.assertEqual(clean_website("http://www. scw.org/services"), "")
        self.assertEqual(
            clean_website("https://example.org/services/affordable- housing/rentals"),
            "https://example.org/services/affordable-housing/rentals",
        )
        self.assertEqual(clean_website("http://http://example.org"), "http://example.org")

    def test_drops_blocked_domains(self):
        self.assertEqual(clean_website("www.spokanehousingventures.org/x"), "")
        self.assertTrue(is_blocked("https://spokanehousingventures.org"))
        self.assertFalse(is_blocked("https://example.org"))


if __name__ == "__main__":
    unittest.main()
