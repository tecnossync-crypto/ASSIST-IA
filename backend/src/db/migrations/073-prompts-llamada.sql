-- Biblioteca de prompts de las llamadas de IA. Cada prompt tiene un identificador (`codigo`, p. ej. "renov-auto") que el
-- sistema que pide la llamada manda en `prompt_id` para elegir cuál se usa en ESA llamada.
CREATE TABLE IF NOT EXISTS prompts_llamada (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    empresa_id           UUID NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
    codigo               TEXT NOT NULL,
    nombre               TEXT NOT NULL,
    descripcion          TEXT,
    contenido            TEXT NOT NULL,
    usar_prompt_generico BOOLEAN NOT NULL DEFAULT false,
    activo               BOOLEAN NOT NULL DEFAULT true,
    creado_en            TIMESTAMPTZ NOT NULL DEFAULT now(),
    actualizado_en       TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (empresa_id, codigo)
);

-- Qué prompt de la biblioteca se usó en cada solicitud (trazabilidad).
ALTER TABLE llamadas_webhook ADD COLUMN IF NOT EXISTS prompt_codigo TEXT;
