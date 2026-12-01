-- Variables que el cliente (su CRM) manda con cada solicitud de llamada: nombre técnico, tipo, si es obligatoria y un
-- ejemplo. Se configuran en el dashboard y se usan como {{nombre}} en los prompts.
ALTER TABLE empresas ADD COLUMN IF NOT EXISTS variables_entrada JSONB NOT NULL DEFAULT '[]';
