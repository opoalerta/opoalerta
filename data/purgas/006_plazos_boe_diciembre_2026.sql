-- Corrección manual de dos registros. Primero ejecutar en modo ensayo
-- (ROLLBACK por defecto en purga-manual.yml); no es una migración automática.
BEGIN;

-- BOE-A-2026-24839, apartado 4.6. El Punto de Acceso General indica el
-- 29/12/2026 como cierre orientativo de General Administrativo.
-- https://www.boe.es/diario_boe/txt.php?id=BOE-A-2026-24839
-- https://administracion.gob.es/empleopublico/resultados-empleo/detalle-empleo?selectorServicio=bolsa_empleo&selectorget=209788
-- Si la convocatoria ya tiene fecha, no se sobreescribe.
UPDATE convocatorias
SET plazo_texto = COALESCE(
        NULLIF(plazo_texto, ''),
        'Veinte días hábiles desde el día siguiente a la publicación en el BOE (apartado 4.6).'
    ),
    fecha_fin_plazo = DATE '2026-12-29',
    fecha_fin_aprox = TRUE,
    actualizada_en = now()
WHERE id = 'boe:BOE-A-2026-24839'
  AND fecha_fin_plazo IS NULL
RETURNING id, fecha_fin_plazo, fecha_fin_aprox;

-- BOE-A-2026-25612, apartado Segundo. Es un resultado: el plazo
-- es para aportar documentos, no una nueva ventana de inscripción.
-- https://www.boe.es/diario_boe/txt.php?id=BOE-A-2026-25612
-- La cadena vacía indica que el plazo de inscripción ya se revisó.
UPDATE convocatorias
SET plazo_texto = '',
    fecha_fin_plazo = NULL,
    fecha_fin_aprox = FALSE,
    actualizada_en = now()
WHERE id = 'boe:BOE-A-2026-25612'
  AND (plazo_texto IS DISTINCT FROM '' OR fecha_fin_plazo IS NOT NULL OR fecha_fin_aprox)
RETURNING id, fecha_fin_plazo, fecha_fin_aprox;

COMMIT;
