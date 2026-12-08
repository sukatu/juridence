import unittest
from datetime import date
from pathlib import Path

from services.record_quality import (
    has_meaningful_date_correction,
    has_meaningful_name_change,
    has_meaningful_place_correction,
    is_obviously_malformed_person_name,
    normalized_text,
)


class RecordQualityRuleTests(unittest.TestCase):
    def test_normalized_text_collapses_whitespace_and_case(self):
        self.assertEqual(normalized_text("  Ama   MENSAH "), "ama mensah")

    def test_name_change_accepts_distinct_name(self):
        self.assertTrue(has_meaningful_name_change("Ama Mensah", "Ama Owusu"))

    def test_name_change_accepts_distinct_alias(self):
        self.assertTrue(
            has_meaningful_name_change(
                "Agnes Dzenawo Avorkpo",
                "Agnes Dzenawo Avorkpo",
                "Agnes Dzenor Avorkpo",
            )
        )

    def test_name_change_rejects_no_op(self):
        self.assertFalse(has_meaningful_name_change("Ama Mensah", " ama  mensah "))
        self.assertFalse(has_meaningful_name_change("", "Ama Mensah"))

    def test_place_correction_requires_a_distinct_place(self):
        self.assertTrue(has_meaningful_place_correction(None, "Accra"))
        self.assertTrue(has_meaningful_place_correction("Kumasi", "Accra"))
        self.assertFalse(has_meaningful_place_correction(None, ""))
        self.assertFalse(has_meaningful_place_correction("Accra", " accra "))

    def test_obvious_place_of_birth_ocr_names_are_rejected(self):
        self.assertTrue(is_obviously_malformed_person_name("th3 J2u9l1y"))
        self.assertTrue(is_obviously_malformed_person_name("o - nAgllm adno"))
        self.assertTrue(is_obviously_malformed_person_name(", Bonn Germany,"))
        self.assertTrue(
            is_obviously_malformed_person_name(
                ", Block B, Arakan Barracks, Burma Camp, Accra,"
            )
        )
        self.assertTrue(is_obviously_malformed_person_name("--"))
        self.assertFalse(is_obviously_malformed_person_name("Juliana Addai"))
        self.assertFalse(is_obviously_malformed_person_name("Mr- Wahab Musah Mumuni"))
        self.assertFalse(is_obviously_malformed_person_name("A-B Mensah"))
        self.assertFalse(is_obviously_malformed_person_name("Nana Osei-Tutu"))

    def test_date_correction_requires_two_distinct_dates(self):
        old_date = date(1990, 1, 1)
        new_date = date(1991, 1, 1)
        self.assertTrue(has_meaningful_date_correction(old_date, new_date))
        self.assertFalse(has_meaningful_date_correction(old_date, old_date))
        self.assertFalse(has_meaningful_date_correction(None, new_date))

    def test_quality_migration_is_non_destructive(self):
        migrations = Path(__file__).parents[1] / "migrations"
        for filename in (
            "add_identity_record_quality.sql",
            "quarantine_malformed_place_names.sql",
            "quarantine_nonidentity_place_fragments.sql",
        ):
            migration_path = migrations / filename
            migration = migration_path.read_text(encoding="utf-8").upper()
            self.assertNotIn("DELETE FROM", migration)
            self.assertNotIn("DROP TABLE", migration)
            self.assertNotIn("TRUNCATE", migration)

    def test_duplicate_cleanup_requires_source_identity(self):
        migration = (
            Path(__file__).parents[1]
            / "migrations"
            / "add_identity_record_quality.sql"
        ).read_text(encoding="utf-8").lower()

        self.assertIn("nullif(btrim(document_filename), '') is not null", migration)
        self.assertIn("nullif(btrim(item_number), '') is not null", migration)

    def test_place_fragment_migration_covers_known_location_only_row(self):
        migration = (
            Path(__file__).parents[1]
            / "migrations"
            / "quarantine_nonidentity_place_fragments.sql"
        ).read_text(encoding="utf-8").lower()

        self.assertIn("lower(btrim(person_name)) = 'lorca'", migration)
        self.assertIn("lower(btrim(coalesce(profession, ''))) = 'murcia'", migration)


if __name__ == "__main__":
    unittest.main()
