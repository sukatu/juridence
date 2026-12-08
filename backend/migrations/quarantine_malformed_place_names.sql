BEGIN;

-- Preserve malformed imports for audit while removing them from user-facing data.
UPDATE correction_of_place_of_birth
SET quality_status = 'quarantined',
    quality_reason = 'Person name is an OCR fragment rather than an identity',
    quality_checked_at = now()
WHERE quality_status <> 'quarantined'
  AND (
      person_name ~ '[0-9]'
      OR person_name ~* '^[[:space:][:punct:]]*[a-z][[:space:]]+-[[:space:]]+'
  );

COMMIT;
