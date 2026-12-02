-- Etiqueta libre de cada campaña (lote), p. ej. "renovaciones-dic": sirve para encontrarla, filtrarla y verla en reportes.
ALTER TABLE campanas ADD COLUMN IF NOT EXISTS etiqueta TEXT;
