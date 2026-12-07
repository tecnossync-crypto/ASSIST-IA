import { pool } from "../db/pool.js";

/** "Hoy" en la zona de la empresa (alias `e` = empresas). */
const SQL_HOY = `(now() AT TIME ZONE COALESCE(e.llamadas_ia_zona, 'America/Santo_Domingo'))::date`;

/** Condición SQL (alias `e` = empresas): a la empresa todavía le quedan llamadas hoy. Sin límite, siempre. */
export const SQL_BAJO_TOPE_DIARIO = `(
  e.llamadas_ia_max_diarias IS NULL OR e.llamadas_ia_max_diarias > COALESCE(
    (SELECT d.enviadas FROM llamadas_ia_envios_diarios d WHERE d.empresa_id = e.id AND d.fecha = ${SQL_HOY}), 0)
)`;

/**
 * Aparta un cupo del día ANTES de originar una llamada (atómico: dos despachadores no pueden pasarse del límite).
 * Devuelve false si ya no queda cupo. Se cuenta aunque no haya límite, para que al configurarlo ya haya historial de hoy.
 */
export async function apartarCupoDiario(empresaId: string): Promise<boolean> {
  const r = await pool.query(
    `INSERT INTO llamadas_ia_envios_diarios AS d (empresa_id, fecha, enviadas)
     SELECT e.id, ${SQL_HOY}, 1 FROM empresas e
     WHERE e.id = $1 AND (e.llamadas_ia_max_diarias IS NULL OR e.llamadas_ia_max_diarias > 0)
     ON CONFLICT (empresa_id, fecha) DO UPDATE SET enviadas = d.enviadas + 1
       WHERE d.enviadas < COALESCE((SELECT llamadas_ia_max_diarias FROM empresas WHERE id = d.empresa_id), 2147483647)
     RETURNING enviadas`,
    [empresaId]
  );
  return (r.rowCount ?? 0) > 0;
}

/** Devuelve el cupo si al final la llamada no se pudo originar. */
export async function devolverCupoDiario(empresaId: string): Promise<void> {
  await pool.query(
    `UPDATE llamadas_ia_envios_diarios d SET enviadas = GREATEST(d.enviadas - 1, 0)
     FROM empresas e WHERE e.id = $1 AND d.empresa_id = e.id AND d.fecha = ${SQL_HOY}`,
    [empresaId]
  );
}

export async function usoDiario(empresaId: string): Promise<{ maximo: number | null; usadas: number }> {
  const r = await pool.query<{ maximo: number | null; usadas: number }>(
    `SELECT e.llamadas_ia_max_diarias AS maximo, COALESCE(
       (SELECT d.enviadas FROM llamadas_ia_envios_diarios d WHERE d.empresa_id = e.id AND d.fecha = ${SQL_HOY}), 0) AS usadas
     FROM empresas e WHERE e.id = $1`,
    [empresaId]
  );
  return { maximo: r.rows[0]?.maximo ?? null, usadas: Number(r.rows[0]?.usadas ?? 0) };
}
