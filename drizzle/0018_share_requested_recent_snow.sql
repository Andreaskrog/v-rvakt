-- Publish only the single recent live measurement reported by the owner on 9 Dec.
-- If no row or more than one row matches, leave all previous visibility unchanged.
WITH added AS (
  SELECT id, measured_at FROM drift_snow_measurements
  WHERE created_at BETWEEN unixepoch('2026-12-09T08:07:33Z')*1000
                       AND unixepoch('2026-12-09T08:14:20Z')*1000
)
UPDATE drift_snow_measurements SET public_depth=1
WHERE (SELECT COUNT(*) FROM added)=1 AND id IN (
  SELECT id FROM added WHERE measured_at BETWEEN
      unixepoch('2026-12-08T08:14:20Z')*1000 AND unixepoch('2026-12-09T08:14:20Z')*1000
);
