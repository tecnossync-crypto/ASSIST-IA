-- Límite diario de llamadas de IA salientes por empresa (API, flujos y campañas). NULL = sin límite.
ALTER TABLE empresas ADD COLUMN IF NOT EXISTS llamadas_ia_max_diarias INTEGER;

-- Cuántas se originaron cada día (en la zona horaria de la empresa).
CREATE TABLE IF NOT EXISTS llamadas_ia_envios_diarios (
    empresa_id UUID NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
    fecha      DATE NOT NULL,
    enviadas   INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (empresa_id, fecha)
);
