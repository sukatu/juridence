BEGIN;

-- Preserve address/location fragments for audit while hiding them from searches.
UPDATE correction_of_place_of_birth
SET quality_status = 'quarantined',
    quality_reason = 'Place or address fragment was extracted as the person name',
    quality_checked_at = now()
WHERE quality_status <> 'quarantined'
  AND (
      person_name ~ '^[[:space:]]*,'
      OR (
          lower(btrim(person_name)) = 'lorca'
          AND lower(btrim(coalesce(profession, ''))) = 'murcia'
      )
  );

COMMIT;
