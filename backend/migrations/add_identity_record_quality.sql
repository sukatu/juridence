BEGIN;

ALTER TABLE change_of_name
    ADD COLUMN IF NOT EXISTS quality_status VARCHAR(20) NOT NULL DEFAULT 'active',
    ADD COLUMN IF NOT EXISTS quality_reason TEXT,
    ADD COLUMN IF NOT EXISTS quality_checked_at TIMESTAMPTZ;

ALTER TABLE correction_of_place_of_birth
    ADD COLUMN IF NOT EXISTS quality_status VARCHAR(20) NOT NULL DEFAULT 'active',
    ADD COLUMN IF NOT EXISTS quality_reason TEXT,
    ADD COLUMN IF NOT EXISTS quality_checked_at TIMESTAMPTZ;

ALTER TABLE correction_of_date_of_birth
    ADD COLUMN IF NOT EXISTS quality_status VARCHAR(20) NOT NULL DEFAULT 'active',
    ADD COLUMN IF NOT EXISTS quality_reason TEXT,
    ADD COLUMN IF NOT EXISTS quality_checked_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS ix_change_of_name_quality_status
    ON change_of_name (quality_status);
CREATE INDEX IF NOT EXISTS ix_correction_of_place_of_birth_quality_status
    ON correction_of_place_of_birth (quality_status);
CREATE INDEX IF NOT EXISTS ix_correction_of_date_of_birth_quality_status
    ON correction_of_date_of_birth (quality_status);

-- Preserve one canonical row from each exact re-import and quarantine the rest.
WITH ranked_name_changes AS (
    SELECT id,
           row_number() OVER (
               PARTITION BY document_filename,
                            item_number,
                            lower(btrim(old_name)),
                            lower(btrim(new_name)),
                            coalesce(lower(btrim(alias_name)), '')
               ORDER BY id
           ) AS copy_number
    FROM change_of_name
    WHERE nullif(btrim(document_filename), '') IS NOT NULL
      AND nullif(btrim(item_number), '') IS NOT NULL
)
UPDATE change_of_name AS entry
SET quality_status = 'quarantined',
    quality_reason = 'Duplicate import of the same Gazette source item',
    quality_checked_at = now()
FROM ranked_name_changes AS ranked
WHERE entry.id = ranked.id
  AND ranked.copy_number > 1;

-- A name-change row must change the name or introduce a distinct alias.
UPDATE change_of_name
SET quality_status = 'quarantined',
    quality_reason = 'No name change or distinct alias was recorded',
    quality_checked_at = now()
WHERE lower(btrim(old_name)) = lower(btrim(new_name))
  AND (
      nullif(btrim(alias_name), '') IS NULL
      OR lower(btrim(alias_name)) = lower(btrim(old_name))
  );

-- OCR-heavy names remain available but are explicitly queued for review.
UPDATE change_of_name
SET quality_status = 'review',
    quality_reason = 'Name text requires OCR review',
    quality_checked_at = now()
WHERE quality_status = 'active'
  AND (
      old_name ~ '[0-9]'
      OR new_name ~ '[0-9]'
      OR old_name !~* '[a-z]'
      OR new_name !~* '[a-z]'
      OR length(old_name) > 120
      OR length(new_name) > 120
  );

-- A place-correction row without either place cannot support the classification.
UPDATE correction_of_place_of_birth
SET quality_status = 'quarantined',
    quality_reason = 'No old or corrected place of birth was extracted',
    quality_checked_at = now()
WHERE nullif(btrim(old_place_of_birth), '') IS NULL
  AND nullif(btrim(new_place_of_birth), '') IS NULL;

UPDATE correction_of_place_of_birth
SET quality_status = 'quarantined',
    quality_reason = 'Old and corrected place of birth are identical',
    quality_checked_at = now()
WHERE nullif(btrim(old_place_of_birth), '') IS NOT NULL
  AND lower(btrim(old_place_of_birth)) = lower(btrim(new_place_of_birth));

UPDATE correction_of_place_of_birth
SET quality_status = 'quarantined',
    quality_reason = 'Person name is an OCR fragment rather than an identity',
    quality_checked_at = now()
WHERE quality_status <> 'quarantined'
  AND (
      person_name ~ '[0-9]'
      OR person_name ~* '^[[:space:][:punct:]]*[a-z][[:space:]]+-[[:space:]]+'
      OR person_name ~ '^[[:space:]]*,'
      OR (
          lower(btrim(person_name)) = 'lorca'
          AND lower(btrim(coalesce(profession, ''))) = 'murcia'
      )
  );

UPDATE correction_of_place_of_birth
SET quality_status = 'review',
    quality_reason = 'Person name requires OCR review',
    quality_checked_at = now()
WHERE quality_status = 'active'
  AND (
      length(btrim(person_name)) < 5
      OR person_name ~* '(^|[[:space:]])(january|february|march|april|june|july|august|september|october|november|december)([[:space:]]|$)'
  );

-- Date corrections are structurally sound today; only uncertain metadata is queued.
UPDATE correction_of_date_of_birth
SET quality_status = 'review',
    quality_reason = 'Source metadata or date difference requires review',
    quality_checked_at = now()
WHERE quality_status = 'active'
  AND (
      gazette_number IS NULL
      OR gazette_date IS NULL
      OR abs(extract(year FROM age(new_date_of_birth, old_date_of_birth))) > 20
  );

COMMIT;
