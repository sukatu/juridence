"""Shared record-quality rules for Gazette-derived identity datasets."""

import re
from typing import Optional

QUALITY_ACTIVE = "active"
QUALITY_REVIEW = "review"
QUALITY_QUARANTINED = "quarantined"


def normalized_text(value: Optional[str]) -> str:
    return " ".join((value or "").split()).casefold()


def has_meaningful_name_change(
    old_name: Optional[str],
    new_name: Optional[str],
    alias_name: Optional[str] = None,
) -> bool:
    old_value = normalized_text(old_name)
    new_value = normalized_text(new_name)
    alias_value = normalized_text(alias_name)

    if not old_value or not new_value:
        return False
    if old_value != new_value:
        return True
    return bool(alias_value and alias_value not in {old_value, new_value})


def has_meaningful_place_correction(
    old_place: Optional[str],
    new_place: Optional[str],
) -> bool:
    old_value = normalized_text(old_place)
    new_value = normalized_text(new_place)

    if not old_value and not new_value:
        return False
    return not (old_value and new_value and old_value == new_value)


def is_obviously_malformed_person_name(value: Optional[str]) -> bool:
    """Identify high-confidence OCR fragments that cannot be person names."""
    text = " ".join((value or "").split())
    if not text or sum(character.isalpha() for character in text) < 3:
        return True
    if any(character.isdigit() for character in text):
        return True
    if text.startswith(","):
        return True
    return bool(re.match(r"^\W*[^\W\d_]\s+-\s+", text, flags=re.UNICODE))


def has_meaningful_date_correction(old_date, new_date) -> bool:
    return bool(old_date and new_date and old_date != new_date)


def visible_quality_filter(model):
    """Keep active/review rows while hiding quarantined source records."""
    from sqlalchemy import or_

    return or_(
        model.quality_status.is_(None),
        model.quality_status != QUALITY_QUARANTINED,
    )


def visible_query(query, model):
    return query.filter(visible_quality_filter(model))
