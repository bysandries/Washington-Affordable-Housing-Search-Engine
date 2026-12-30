import unittest

from scrapers.org_sites import _page_names, link_score, name_score

PROP = {"building_name": "Willow Crossing Apartments", "address": "1234 Main St", "city": "Kent",
        "phone": "(253) 555-0142"}
EMPTY = {"text": "", "heading": "", "card": ""}


class NameMatchTest(unittest.TestCase):
    def test_same_name_scores_high(self):
        self.assertGreaterEqual(name_score("The Willow Crossing Apartments", "Willow Crossing"), 0.85)

    def test_different_name_scores_low(self):
        self.assertLess(name_score("Willow Crossing", "Cedar Ridge"), 0.6)

    def test_generic_link_text_uses_card_heading(self):
        link = {"text": "Visit Property", "heading": "Willow Crossing", "card": ""}
        self.assertGreaterEqual(link_score(PROP, "https://example.com/", link), 0.85)
        self.assertLess(link_score(PROP, "https://example.com/", {**link, "heading": "Cedar Ridge"}), 0.85)

    def test_building_domain_counts(self):
        self.assertGreaterEqual(link_score(PROP, "https://www.willowcrossing.com", EMPTY), 0.85)
        # but not a deep page on some other site that happens to contain the words
        self.assertLess(link_score(PROP, "https://www.willowcrossing.com/blog/x", EMPTY), 0.85)

    def test_phone_on_card_counts(self):
        link = {"text": "Visit Property", "heading": "", "card": "Call 253-555-0142"}
        self.assertGreaterEqual(link_score(PROP, "https://unrelated.example/", link), 0.85)


class PageCheckTest(unittest.TestCase):
    def test_page_must_name_building_and_place(self):
        self.assertTrue(_page_names("Willow Crossing - 1234 Main St, Kent WA", PROP))
        self.assertTrue(_page_names("Welcome to Willow Crossing in Kent", PROP))
        self.assertFalse(_page_names("Cedar Ridge, 1234 Main St, Kent", PROP))
        self.assertFalse(_page_names("Willow Crossing", PROP))

    def test_listing_page_needs_street_number(self):
        self.assertFalse(_page_names("Willow Crossing in Kent", PROP, need_number=True))
        self.assertTrue(_page_names("Willow Crossing, 1234 Main St", PROP, need_number=True))


if __name__ == "__main__":
    unittest.main()
