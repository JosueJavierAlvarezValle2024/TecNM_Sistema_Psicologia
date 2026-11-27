-- Additive migration (phase 3B adjustments, approved 26/nov/2026). Safe to re-run.
-- ASSIST-A wording aligned with the department PDF (docs/fuentes-departamento/ASSIST-A.pdf):
--   A) P6 and P7 option labels with the comma of the PDF ("Sí, últimos 3 meses", "Sí, antes"). Values do not change.
--   B) P3, P4 and P5 titles state the period "(últimos 3 meses)". The PDF only states it for P2; for P3–P5 it is
--      inferred from the PDF header ("Periodo: Vida y últimos 3 meses") and must be validated by the department.
-- Scores, values and cut-off points do not change. Stored answers keep their values; labels are read from here.
BEGIN;

UPDATE instrument_items AS item
SET response_options = '[{"value":0,"label":"No"},{"value":6,"label":"Sí, últimos 3 meses"},{"value":3,"label":"Sí, antes"}]'::jsonb
FROM clinical_instruments AS instrument
WHERE instrument.id = item.instrument_id AND instrument.code = 'ASSISTA' AND item.item_number IN (6, 7)
  AND item.response_options = '[{"value":0,"label":"No"},{"value":6,"label":"Sí últimos 3 meses"},{"value":3,"label":"Sí antes"}]'::jsonb;

UPDATE instrument_items AS item
SET question_text = item.question_text || ' (últimos 3 meses)'
FROM clinical_instruments AS instrument
WHERE instrument.id = item.instrument_id AND instrument.code = 'ASSISTA' AND item.item_number IN (3, 4, 5)
  AND item.question_text NOT LIKE '%(últimos 3 meses)';

COMMIT;
