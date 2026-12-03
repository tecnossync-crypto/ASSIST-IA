import { pool } from "../db/pool.js";

/** Últimos 10 dígitos: "+1 (809) 555-1234" y "8095551234" son el mismo número. */
export function claveNumero(numero: string): string {
  return numero.replace(/\D/g, "").slice(-10);
}

/**
 * Números de PRUEBA (variable NUMEROS_PRUEBA, separados por coma: "8095551234,8295559999"). Nunca se pausan por "no le
 * interesa" ni se descartan como duplicados, para poder repetir pruebas sin tocar la base de datos. Solo estos números:
 * a los clientes reales se les sigue respetando la pausa.
 */
export function clavesDePrueba(): string[] {
  return (process.env.NUMEROS_PRUEBA ?? "")
    .split(/[,;\s]+/)
    .map(claveNumero)
    .filter((c) => c.length >= 7);
}

export function esNumeroDePrueba(numero: string): boolean {
  const clave = claveNumero(numero);
  return clave.length >= 7 && clavesDePrueba().includes(clave);
}

export interface Pausa {
  id: string;
  numero: string;
  hasta: string | null;
  motivo: string | null;
  creado_en: string;
}

/** ¿Hay una pausa vigente para este número? (sin fecha de fin = vigente siempre hasta que se quite). */
export async function numeroPausado(empresaId: string, numero: string): Promise<Pausa | null> {
  const clave = claveNumero(numero);
  if (clave.length < 7 || esNumeroDePrueba(numero)) return null;
  const r = await pool.query<Pausa>(
    `SELECT id, numero, hasta, motivo, creado_en FROM numeros_pausados
     WHERE empresa_id = $1 AND numero_clave = $2 AND (hasta IS NULL OR hasta > now())`,
    [empresaId, clave]
  );
  return r.rows[0] ?? null;
}

/** Pausa un número `dias` días (null/0 = sin fecha de fin). Si ya estaba pausado, la pausa más larga manda. */
export async function pausarNumero(opts: {
  empresaId: string;
  numero: string;
  dias: number | null;
  motivo: string;
  llamadaId?: string | null;
}): Promise<void> {
  const clave = claveNumero(opts.numero);
  if (clave.length < 7 || esNumeroDePrueba(opts.numero)) return;
  const dias = opts.dias && opts.dias > 0 ? Math.min(Math.floor(opts.dias), 3650) : null;
  await pool.query(
    `INSERT INTO numeros_pausados (empresa_id, numero, numero_clave, hasta, motivo, llamada_id)
     VALUES ($1, $2, $3, CASE WHEN $4::int IS NULL THEN NULL ELSE now() + ($4::int || ' days')::interval END, $5, $6)
     ON CONFLICT (empresa_id, numero_clave) DO UPDATE SET
       hasta = CASE
         WHEN numeros_pausados.hasta IS NULL OR EXCLUDED.hasta IS NULL THEN NULL
         WHEN numeros_pausados.hasta IS NOT NULL AND numeros_pausados.hasta < now() THEN EXCLUDED.hasta
         ELSE GREATEST(numeros_pausados.hasta, EXCLUDED.hasta)
       END,
       motivo = EXCLUDED.motivo, llamada_id = EXCLUDED.llamada_id, creado_en = now()`,
    [opts.empresaId, opts.numero, clave, dias, opts.motivo.slice(0, 300), opts.llamadaId ?? null]
  );
}

/**
 * Corta todo lo que tenga pendiente un número, para que no siga siendo repetitivo: llamadas en la cola (incluye
 * reintentos y seguimientos escalonados), números de campañas que todavía no se llaman y el seguimiento que propuso la
 * IA (el que programó un vendedor a mano no se toca).
 */
export async function cancelarPendientesDe(empresaId: string, numero: string): Promise<{ cola: number; campanas: number; seguimientos: number }> {
  const clave = claveNumero(numero);
  if (clave.length < 7) return { cola: 0, campanas: 0, seguimientos: 0 };
  const [cola, campanas, seguimientos] = await Promise.all([
    pool.query(
      `UPDATE llamadas_programadas SET estado = 'cancelada'
       WHERE empresa_id = $1 AND estado = 'pendiente' AND right(regexp_replace(numero, '\D', '', 'g'), 10) = $2`,
      [empresaId, clave]
    ),
    pool.query(
      `UPDATE campana_contactos SET estado = 'fallida'
       WHERE empresa_id = $1 AND estado = 'pendiente' AND es_prueba = false
         AND right(regexp_replace(numero, '\D', '', 'g'), 10) = $2`,
      [empresaId, clave]
    ),
    pool.query(
      `UPDATE contactos SET seguimiento_estado = NULL, seguimiento_fecha = NULL, seguimiento_nota = NULL,
              seguimiento_origen = NULL, actualizado_en = now()
       WHERE empresa_id = $1 AND seguimiento_estado = 'pendiente' AND seguimiento_origen = 'ia'
         AND right(regexp_replace(numero, '\D', '', 'g'), 10) = $2`,
      [empresaId, clave]
    ),
  ]);
  return { cola: cola.rowCount ?? 0, campanas: campanas.rowCount ?? 0, seguimientos: seguimientos.rowCount ?? 0 };
}
