import unittest
from datetime import date
from pathlib import Path

from services.company_bulletin_extractor import (
    INTENDED_DISSOLUTION_STAGE,
    ExtractedBulletin,
    _intended_dissolution_list_notices,
    apply_bulletin_metadata,
)


class IntendedDissolutionListTests(unittest.TestCase):
    def test_extracts_every_numbered_row_without_requiring_a_company_suffix(self):
        pages = [
            """
            LIST OF COMPANIES TO BE DISSOLVED WITHOUT FULL WINDING UP
            No.   Company Names
            1     03 PETROLEUM AND LOGISTICS SERVICES LIMITED
            2     1ST UNIQUE FUN CLUB
            """,
            """
            LIST OF COMPANIES TO BE DISSOLVED WITHOUT FULL WINDING UP
            3     MINISTRY OF EXAMPLE
            """,
        ]

        notices = _intended_dissolution_list_notices(pages, None)

        self.assertEqual([notice.source_item_number for notice in notices], ["1", "2", "3"])
        self.assertEqual(notices[-1].company_name, "MINISTRY OF EXAMPLE")
        self.assertTrue(all(notice.notice_type == "COMPANY_DISSOLUTION" for notice in notices))
        self.assertTrue(all(notice.is_verified for notice in notices))
        self.assertTrue(all(notice.review_status == "VERIFIED" for notice in notices))
        self.assertTrue(all(notice.extraction_confidence == 0.99 for notice in notices))
        self.assertTrue(all(notice.dissolution_date is None for notice in notices))
        self.assertEqual(notices[0].metadata["notice_stage"], INTENDED_DISSOLUTION_STAGE)

    def test_rejects_a_gap_in_the_printed_sequence(self):
        pages = [
            """
            LIST OF COMPANIES TO BE DISSOLVED WITHOUT FULL WINDING UP
            1     FIRST COMPANY LIMITED
            3     THIRD COMPANY LIMITED
            """
        ]

        with self.assertRaisesRegex(ValueError, "expected item 2"):
            _intended_dissolution_list_notices(pages, None)

    def test_applies_cover_notice_metadata_without_marking_dissolution_complete(self):
        notice = _intended_dissolution_list_notices(
            [
                """
                LIST OF COMPANIES TO BE DISSOLVED WITHOUT FULL WINDING UP
                1     EXAMPLE COMPANY LIMITED
                """
            ],
            None,
        )[0]
        bulletin = ExtractedBulletin(
            source_path=Path("example.pdf"),
            source_sha256="a" * 64,
            source_filename="example.pdf",
            volume_number=None,
            issue_date=None,
            publication_date=None,
            page_count=1,
            file_size_bytes=1,
            notices=[notice],
        )

        apply_bulletin_metadata(
            bulletin,
            publication_date=date(2026, 12, 2),
            publication_title="Notice of Intended Dissolution Without Full Winding Up",
            notice_reference="ORC/A3/ED/02H",
            objection_deadline=date(2027, 2, 2),
            statutory_section="289",
            act_reference="Companies Act, 2019 (Act 992)",
            notice_stage=INTENDED_DISSOLUTION_STAGE,
        )

        self.assertEqual(bulletin.publication_date, date(2026, 12, 2))
        self.assertEqual(notice.notice_reference, "ORC/A3/ED/02H")
        self.assertEqual(notice.objection_deadline, date(2027, 2, 2))
        self.assertEqual(notice.statutory_section, "289")
        self.assertIsNone(notice.dissolution_date)


if __name__ == "__main__":
    unittest.main()
