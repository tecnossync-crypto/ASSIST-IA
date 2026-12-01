-- Interés del cliente según lo que dijo en la llamada (lo clasifica la IA al resumir): interesado | no_interesado |
-- indeciso. NULL = no se pudo saber. Dispara los flujos "el cliente no está interesado / sí está interesado".
ALTER TABLE transcripciones ADD COLUMN IF NOT EXISTS interes TEXT;

-- Números a los que NO se debe volver a llamar (por un tiempo o sin límite). Los llena el flujo "pausar número";
-- la API de llamadas, los reintentos y las campañas lo respetan. numero_clave = últimos 10 dígitos.
CREATE TABLE IF NOT EXISTS numeros_pausados (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    empresa_id   UUID NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
    numero       TEXT NOT NULL,
    numero_clave TEXT NOT NULL,
    hasta        TIMESTAMPTZ,            -- NULL = sin fecha de fin
    motivo       TEXT,
    llamada_id   UUID,
    creado_en    TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (empresa_id, numero_clave)
);
