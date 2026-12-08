#!/usr/bin/env python3
import argparse
import sys
from collections import Counter
from datetime import date
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from database import Base, SessionLocal, engine  # noqa: E402
import models  # noqa: E402,F401
from models.gazette import Gazette  # noqa: E402,F401
from services.company_bulletin_extractor import (  # noqa: E402
    apply_bulletin_metadata,
    discover_unique_pdfs,
    extract_company_bulletin,
)
from services.company_bulletin_importer import import_bulletin  # noqa: E402
from services.company_bulletin_snapshot import (  # noqa: E402
    read_bulletin_snapshot,
    write_bulletin_snapshot,
)


def parse_args():
    parser = argparse.ArgumentParser(
        description="Extract Companies Bulletin lifecycle notices with source metadata."
    )
    parser.add_argument("paths", nargs="*", type=Path, help="PDF files or folders containing PDFs")
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Insert new source and notice records. Without this flag the run is read-only.",
    )
    parser.add_argument("--limit", type=int, default=None, help="Process at most this many unique PDFs")
    parser.add_argument("--publication-date", type=date.fromisoformat, help="Source date (YYYY-MM-DD)")
    parser.add_argument("--publication-title", help="Exact title of the source notice")
    parser.add_argument("--source-authority", help="Publishing authority")
    parser.add_argument("--notice-reference", help="Reference printed on the covering notice")
    parser.add_argument("--objection-deadline", type=date.fromisoformat, help="Deadline (YYYY-MM-DD)")
    parser.add_argument("--statutory-section", help="Applicable statutory section")
    parser.add_argument("--act-reference", help="Applicable Act reference")
    parser.add_argument("--notice-stage", help="Lifecycle stage recorded for every extracted notice")
    parser.add_argument(
        "--snapshot-in",
        type=Path,
        help="Load previously validated extraction results from a JSON or JSON.GZ snapshot",
    )
    parser.add_argument(
        "--snapshot-out",
        type=Path,
        help="Write validated extraction results to a portable JSON or JSON.GZ snapshot",
    )
    parser.add_argument(
        "--source-path-override",
        type=Path,
        help="Replace the stored source path after loading a single-bulletin snapshot",
    )
    return parser.parse_args()


def main():
    args = parse_args()
    if args.snapshot_in and args.paths:
        raise SystemExit("Use either PDF paths or --snapshot-in, not both.")
    if args.source_path_override and not args.snapshot_in:
        raise SystemExit("--source-path-override requires --snapshot-in.")

    totals = Counter()
    if args.snapshot_in:
        parsed = read_bulletin_snapshot(args.snapshot_in)
        if args.limit:
            parsed = parsed[: args.limit]
        if args.source_path_override:
            if len(parsed) != 1:
                raise SystemExit("--source-path-override requires exactly one bulletin.")
            parsed[0].source_path = args.source_path_override
    else:
        paths = discover_unique_pdfs(args.paths)
        if args.limit:
            paths = paths[: args.limit]
        if not paths:
            raise SystemExit("No PDF files found.")
        parsed = [extract_company_bulletin(path) for path in paths]

    for index, bulletin in enumerate(parsed, start=1):
        apply_bulletin_metadata(
            bulletin,
            publication_date=args.publication_date,
            publication_title=args.publication_title,
            source_authority=args.source_authority,
            notice_reference=args.notice_reference,
            objection_deadline=args.objection_deadline,
            statutory_section=args.statutory_section,
            act_reference=args.act_reference,
            notice_stage=args.notice_stage,
        )
        by_type = Counter(notice.notice_type for notice in bulletin.notices)
        totals.update(by_type)
        type_summary = ", ".join(f"{key}={value}" for key, value in sorted(by_type.items()))
        print(
            f"[{index}/{len(parsed)}] volume={bulletin.volume_number or '?'} "
            f"date={bulletin.publication_date or '?'} notices={len(bulletin.notices)} "
            f"file={bulletin.source_filename}{' [' + type_summary + ']' if type_summary else ''}"
        )

    print("\nUnique sources:", len(parsed))
    print("Extracted notices:", sum(totals.values()))
    for notice_type, count in sorted(totals.items()):
        print(f"  {notice_type}: {count}")

    if args.snapshot_out:
        snapshot_counts = write_bulletin_snapshot(args.snapshot_out, parsed)
        print(
            f"\nSnapshot written: {args.snapshot_out} "
            f"({snapshot_counts['bulletins']} sources, {snapshot_counts['notices']} notices)"
        )

    if not args.apply:
        print("\nDry run only. Re-run with --apply to insert additive records.")
        return

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    imported = Counter()
    try:
        for bulletin in parsed:
            imported.update(import_bulletin(db, bulletin))
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()

    print("\nImport complete:")
    for key, value in sorted(imported.items()):
        print(f"  {key}: {value}")


if __name__ == "__main__":
    main()
