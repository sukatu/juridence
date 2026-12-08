import gzip
import json
import tempfile
import unittest
from datetime import date
from pathlib import Path

from services.company_bulletin_extractor import (
    INTENDED_DISSOLUTION_STAGE,
    ExtractedBulletin,
    ExtractedNotice,
)
from services.company_bulletin_snapshot import (
    read_bulletin_snapshot,
    write_bulletin_snapshot,
)


class CompanyBulletinSnapshotTests(unittest.TestCase):
    def setUp(self):
        self.bulletin = ExtractedBulletin(
            source_path=Path("/workstation/private/source.pdf"),
            source_sha256="a" * 64,
            source_filename="source.pdf",
            volume_number=None,
            issue_date=date(2026, 12, 2),
            publication_date=date(2026, 12, 2),
            page_count=2,
            file_size_bytes=123,
            notices=[
                self._notice("1", "FIRST COMPANY LIMITED", 1),
                self._notice("2", "SECOND COMPANY LIMITED", 2),
            ],
            metadata={"publication_title": "Intended dissolution list"},
        )

    def test_round_trips_dates_metadata_and_portable_source_path(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            path = Path(temp_dir) / "snapshot.json.gz"
            counts = write_bulletin_snapshot(path, [self.bulletin])
            loaded = read_bulletin_snapshot(path)

        self.assertEqual(counts, {"bulletins": 1, "notices": 2})
        self.assertEqual(loaded[0].source_path, Path("source.pdf"))
        self.assertEqual(loaded[0].publication_date, date(2026, 12, 2))
        self.assertEqual(loaded[0].notices[0].objection_deadline, date(2027, 2, 2))
        self.assertEqual(
            loaded[0].notices[0].metadata["notice_stage"],
            INTENDED_DISSOLUTION_STAGE,
        )

    def test_rejects_an_incomplete_item_sequence(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            path = Path(temp_dir) / "snapshot.json.gz"
            write_bulletin_snapshot(path, [self.bulletin])
            with gzip.open(path, "rt", encoding="utf-8") as input_file:
                payload = json.load(input_file)
            payload["bulletins"][0]["notices"][1]["source_item_number"] = "3"
            with gzip.open(path, "wt", encoding="utf-8") as output:
                json.dump(payload, output)

            with self.assertRaisesRegex(ValueError, "item sequence is incomplete"):
                read_bulletin_snapshot(path)

    @staticmethod
    def _notice(item_number, company_name, page):
        return ExtractedNotice(
            notice_type="COMPANY_DISSOLUTION",
            company_name=company_name,
            source_item_number=item_number,
            source_page=page,
            publication_date=date(2026, 12, 2),
            event_date=date(2026, 12, 2),
            objection_deadline=date(2027, 2, 2),
            review_status="VERIFIED",
            is_verified=True,
            metadata={"notice_stage": INTENDED_DISSOLUTION_STAGE},
        )


if __name__ == "__main__":
    unittest.main()
