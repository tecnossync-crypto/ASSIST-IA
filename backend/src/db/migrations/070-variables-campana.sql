-- Variables propias de cada fila de una campaña (lote): columnas extra del CSV (aseguradora, vencimiento…) que se usan
-- como {{variables}} en el prompt de la llamada a ese número.
ALTER TABLE campana_contactos ADD COLUMN IF NOT EXISTS variables JSONB NOT NULL DEFAULT '{}';
