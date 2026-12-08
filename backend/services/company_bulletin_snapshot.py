import gzip
import json
import re
from dataclasses import asdict
from datetime import date
from pathlib import Path
from typing import Any, Dict, Iterable, List

from services.company_bulletin_extractor import (
    EXTRACTION_VERSION,
    INTENDED_DISSOLUTION_STAGE,
    ExtractedBulletin,
    ExtractedNotice,
    notice_record_key,
)


SNAPSHOT_SCHEMA_VERSION = 1

_NOTICE_DATE_FIELDS = {
    "publication_date",
    "event_date",
    "effective_date",
    "incorporation_date",
    "dissolution_date",
    "strike_off_date",
    "objection_deadline",
    "winding_up_date",
    "liquidation_date",
    "cessation_date",
}


def write_bulletin_snapshot(
    path: Path, bulletins: Iterable[ExtractedBulletin]
) -> Dict[str, int]:
    """Write a compact, portable snapshot of already validated extraction results."""
    target = Path(path).expanduser().resolve()
    target.parent.mkdir(parents=True, exist_ok=True)
    serialized = [_serialize_bulletin(bulletin) for bulletin in bulletins]
    payload = {
        "schema_version": SNAPSHOT_SCHEMA_VERSION,
        "extraction_version": EXTRACTION_VERSION,
        "bulletin_count": len(serialized),
        "notice_count": sum(item["notice_count"] for item in serialized),
        "bulletins": serialized,
    }
    with _open_text(target, "wt") as output:
        json.dump(payload, output, ensure_ascii=True, separators=(",", ":"))
    return {
        "bulletins": payload["bulletin_count"],
        "notices": payload["notice_count"],
    }


def read_bulletin_snapshot(path: Path) -> List[ExtractedBulletin]:
    """Load and validate a portable extraction snapshot before any database work."""
    source = Path(path).expanduser().resolve()
    with _open_text(source, "rt") as input_file:
        payload = json.load(input_file)

    if payload.get("schema_version") != SNAPSHOT_SCHEMA_VERSION:
        raise ValueError("Unsupported company bulletin snapshot schema version.")
    if payload.get("extraction_version") != EXTRACTION_VERSION:
        raise ValueError("Snapshot extraction version does not match this importer.")

    bulletin_items = payload.get("bulletins")
    if not isinstance(bulletin_items, list):
        raise ValueError("Snapshot bulletins must be a list.")
    if payload.get("bulletin_count") != len(bulletin_items):
        raise ValueError("Snapshot bulletin count does not match its contents.")

    bulletins = [_deserialize_bulletin(item) for item in bulletin_items]
    notice_count = sum(len(bulletin.notices) for bulletin in bulletins)
    if payload.get("notice_count") != notice_count:
        raise ValueError("Snapshot notice count does not match its contents.")
    return bulletins


def _serialize_bulletin(bulletin: ExtractedBulletin) -> Dict[str, Any]:
    notices = [_without_none(asdict(notice)) for notice in bulletin.notices]
    return _without_none(
        {
            # Absolute workstation paths are not portable. The importing command can
            # supply the production source path after loading the snapshot.
            "source_path": bulletin.source_filename,
            "source_sha256": bulletin.source_sha256,
            "source_filename": bulletin.source_filename,
            "volume_number": bulletin.volume_number,
            "issue_date": bulletin.issue_date,
            "publication_date": bulletin.publication_date,
            "page_count": bulletin.page_count,
            "file_size_bytes": bulletin.file_size_bytes,
            "notice_count": len(notices),
            "notices": notices,
            "metadata": bulletin.metadata,
        }
    )


def _deserialize_bulletin(item: Dict[str, Any]) -> ExtractedBulletin:
    if not isinstance(item, dict):
        raise ValueError("Snapshot bulletin entries must be objects.")
    digest = item.get("source_sha256", "")
    if not re.fullmatch(r"[0-9a-f]{64}", digest):
        raise ValueError("Snapshot source SHA-256 is invalid.")

    notice_items = item.get("notices")
    if not isinstance(notice_items, list):
        raise ValueError("Snapshot notices must be a list.")
    if item.get("notice_count") != len(notice_items):
        raise ValueError("Snapshot bulletin notice count does not match its contents.")

    notices = [_deserialize_notice(notice) for notice in notice_items]
    bulletin = ExtractedBulletin(
        source_path=Path(item.get("source_path") or item["source_filename"]),
        source_sha256=digest,
        source_filename=item["source_filename"],
        volume_number=item.get("volume_number"),
        issue_date=_date_value(item.get("issue_date")),
        publication_date=_date_value(item.get("publication_date")),
        page_count=int(item["page_count"]),
        file_size_bytes=int(item["file_size_bytes"]),
        notices=notices,
        metadata=item.get("metadata") or {},
    )
    _validate_bulletin(bulletin)
    return bulletin


def _deserialize_notice(item: Dict[str, Any]) -> ExtractedNotice:
    if not isinstance(item, dict):
        raise ValueError("Snapshot notice entries must be objects.")
    values = dict(item)
    for field_name in _NOTICE_DATE_FIELDS:
        if field_name in values:
            values[field_name] = _date_value(values[field_name])
    return ExtractedNotice(**values)


def _validate_bulletin(bulletin: ExtractedBulletin) -> None:
    record_keys = [
        notice_record_key(bulletin.source_sha256, notice)
        for notice in bulletin.notices
    ]
    if len(record_keys) != len(set(record_keys)):
        raise ValueError("Snapshot contains duplicate lifecycle record keys.")

    intended = [
        notice
        for notice in bulletin.notices
        if notice.metadata.get("notice_stage") == INTENDED_DISSOLUTION_STAGE
    ]
    if not intended:
        return
    if len(intended) != len(bulletin.notices):
        raise ValueError("Intended-dissolution snapshot contains mixed notice stages.")
    expected = list(range(1, len(intended) + 1))
    try:
        actual = [int(notice.source_item_number or "") for notice in intended]
    except ValueError as error:
        raise ValueError("Intended-dissolution snapshot has a non-numeric item number.") from error
    if actual != expected:
        raise ValueError("Intended-dissolution snapshot item sequence is incomplete.")


def _without_none(value: Any) -> Any:
    if isinstance(value, dict):
        return {
            key: _without_none(item)
            for key, item in value.items()
            if item is not None
        }
    if isinstance(value, list):
        return [_without_none(item) for item in value]
    if isinstance(value, date):
        return value.isoformat()
    return value


def _date_value(value: Any) -> Any:
    if value is None or isinstance(value, date):
        return value
    return date.fromisoformat(value)


def _open_text(path: Path, mode: str):
    if path.suffix.lower() == ".gz":
        return gzip.open(path, mode, encoding="utf-8")
    return path.open(mode, encoding="utf-8")
