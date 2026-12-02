import { pool } from "../db/pool.js";

export interface PromptLlamada {
  id: string;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  contenido: string;
  usar_prompt_generico: boolean;
  activo: boolean;
}

export const CODIGO_VALIDO = /^[a-zA-Z0-9_-]{2,60}$/;

/** Busca un prompt activo por su identificador (`codigo`) o por su id interno. */
export async function resolverPromptPorId(empresaId: string, identificador: string): Promise<PromptLlamada | null> {
  const r = await pool.query<PromptLlamada>(
    `SELECT id, codigo, nombre, descripcion, contenido, usar_prompt_generico, activo
     FROM prompts_llamada
     WHERE empresa_id = $1 AND activo = true AND (lower(codigo) = lower($2) OR id::text = $2)
     LIMIT 1`,
    [empresaId, identificador.trim()]
  );
  return r.rows[0] ?? null;
}
