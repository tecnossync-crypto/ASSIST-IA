import { pool } from "../db/pool.js";
import { despacharColaIA, encolarLlamadaIA } from "./cola-salida-ia.js";
import { normalizarNumero } from "./telefono.js";
import { enviarResultadoLlamada } from "./webhook-resultado.js";
import { cancelarPendientesDe, pausarNumero } from "./pausas.js";

export type Disparador =
  | "llamada_completada"
  | "llamada_no_contesta"
  | "llamada_transferida"
  | "cliente_no_interesado"
  | "cliente_interesado";

export interface FlujoTrabajo {
  id: string;
  accion: "agregar_etiqueta" | "crear_solicitud" | "enviar_webhook" | "detener_seguimientos" | "pausar_numero";
  accion_datos: {
    etiqueta?: string;
    tipo?: string;
    descripcion?: string;
    retraso_minutos?: number | string;
    url?: string;
    clave_api?: string;
    incluir_transcripcion?: boolean | string;
    /** pausar_numero: días sin volver a llamar (vacío o 0 = sin fecha de fin). */
    dias?: number | string;
  };
  /** Filtro opcional: el flujo solo corre si la variable que mandó el cliente vale esto. */
  disparador_datos?: { variable?: string; valor?: string };
}

const MAX_RETRASO_MINUTOS = 60 * 24 * 30; // 30 días

/** Minutos de espera configurados en la regla (0 = ejecutar al instante). */
export function retrasoMinutos(accionDatos: { retraso_minutos?: number | string } | null | undefined): number {
  const n = Number(accionDatos?.retraso_minutos ?? 0);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(Math.floor(n), MAX_RETRASO_MINUTOS);
}

/** Ejecuta la acción de un flujo de "al terminar una llamada…" (ahora, o desde la cola de pendientes). */
export async function ejecutarAccionPostLlamada(
  flujo: FlujoTrabajo,
  ctx: { empresaId: string; numeroCliente: string; llamadaId: string | null; disparador: string }
): Promise<void> {
  const { empresaId, numeroCliente, llamadaId, disparador } = ctx;
  if (flujo.accion === "agregar_etiqueta" && flujo.accion_datos.etiqueta) {
    await pool.query(
      // Ya no se crean contactos: la etiqueta solo se agrega si el contacto ya existe.
      `UPDATE contactos
       SET etiquetas = ARRAY(SELECT DISTINCT unnest(etiquetas || ARRAY[$3::text])), actualizado_en = now()
       WHERE empresa_id = $1 AND numero = $2`,
      [empresaId, normalizarNumero(numeroCliente), flujo.accion_datos.etiqueta]
    );
  } else if (flujo.accion === "crear_solicitud") {
    await pool.query(
      `INSERT INTO solicitudes (empresa_id, llamada_id, tipo, descripcion)
       VALUES ($1, $2, $3, $4)`,
      [
        empresaId,
        llamadaId,
        flujo.accion_datos.tipo ?? "seguimiento",
        flujo.accion_datos.descripcion ?? `Generado automáticamente por flujo de trabajo (${disparador}).`,
      ]
    );
  } else if (flujo.accion === "detener_seguimientos") {
    await cancelarPendientesDe(empresaId, numeroCliente);
  } else if (flujo.accion === "pausar_numero") {
    const dias = Number(flujo.accion_datos.dias ?? 0);
    await pausarNumero({
      empresaId,
      numero: numeroCliente,
      dias: Number.isFinite(dias) && dias > 0 ? dias : null,
      motivo: `Regla de flujo de trabajo (${disparador})`,
      llamadaId,
    });
    await cancelarPendientesDe(empresaId, numeroCliente);
  } else if (flujo.accion === "enviar_webhook") {
    await enviarResultadoLlamada(flujo.accion_datos, { llamadaId, disparador });
  }
}

/** Espera mínima para "enviar resultado": deja que termine de guardarse la grabación y el resumen de la llamada. */
const ESPERA_MINIMA_WEBHOOK = 2;

/** ¿La llamada cumple el filtro del flujo (variable = valor)? Sin filtro, siempre. Se compara sin mayúsculas ni espacios. */
async function cumpleFiltro(flujo: FlujoTrabajo, llamadaId: string): Promise<boolean> {
  const variable = flujo.disparador_datos?.variable?.trim();
  if (!variable) return true;
  const r = await pool.query<{ variables: Record<string, string> | null }>(
    `SELECT w.variables FROM llamadas_webhook w JOIN llamadas l ON l.call_sid = w.call_sid
     WHERE l.id = $1 ORDER BY w.creado_en DESC LIMIT 1`,
    [llamadaId]
  );
  const valor = r.rows[0]?.variables?.[variable];
  return valor !== undefined && String(valor).trim().toLowerCase() === String(flujo.disparador_datos?.valor ?? "").trim().toLowerCase();
}

/**
 * Evalúa los flujos de trabajo activos de una empresa para el disparador
 * dado y ejecuta sus acciones. Se llama desde el webhook de call-status,
 * una vez que se conoce el resultado final de la llamada. Si la regla tiene
 * un tiempo de espera (retraso_minutos), la acción queda en flujos_pendientes
 * y la ejecuta el despachador cuando llegue la hora.
 */
export async function ejecutarFlujosTrabajo(opts: {
  empresaId: string;
  disparador: Disparador;
  numeroCliente: string;
  llamadaId: string;
}) {
  const { empresaId, disparador, numeroCliente, llamadaId } = opts;

  const flujos = await pool.query<FlujoTrabajo>(
    `SELECT id, accion, accion_datos, disparador_datos FROM flujos_trabajo
     WHERE empresa_id = $1 AND disparador = $2 AND activo = true`,
    [empresaId, disparador]
  );

  for (const flujo of flujos.rows) {
    try {
      if (!(await cumpleFiltro(flujo, llamadaId))) continue;
      const base = retrasoMinutos(flujo.accion_datos);
      const espera = flujo.accion === "enviar_webhook" ? Math.max(base, ESPERA_MINIMA_WEBHOOK) : base;
      if (espera > 0) {
        await pool.query(
          `INSERT INTO flujos_pendientes (empresa_id, flujo_id, llamada_id, numero, disparador, ejecutar_en)
           VALUES ($1, $2, $3, $4, $5, now() + ($6 || ' minutes')::interval)`,
          [empresaId, flujo.id, llamadaId, numeroCliente, disparador, String(espera)]
        );
      } else {
        await ejecutarAccionPostLlamada(flujo, { empresaId, numeroCliente, llamadaId, disparador });
      }
    } catch (err) {
      console.error(`[flujo ${flujo.id}] error ejecutando acción:`, err);
    }
  }
}

interface FlujoEtiqueta {
  id: string;
  disparador_datos: { etiqueta?: string };
  accion: string;
  accion_datos: { modo?: "inmediato" | "programada"; fecha?: string; retraso_minutos?: number | string };
}

/**
 * Evalúa los flujos "se agrega una etiqueta a un contacto" — se llama desde
 * PUT /api/contactos/:id/etiquetas con SOLO las etiquetas que se acaban de
 * agregar en esta actualización (no las que el contacto ya tenía, para no
 * volver a disparar la regla cada vez que se guarda sin cambios reales).
 */
export async function ejecutarFlujosPorEtiquetasNuevas(opts: {
  empresaId: string;
  contactoId: string;
  numero: string;
  etiquetasNuevas: string[];
}): Promise<void> {
  const { empresaId, contactoId, numero, etiquetasNuevas } = opts;
  if (etiquetasNuevas.length === 0) return;

  const flujos = await pool.query<FlujoEtiqueta>(
    `SELECT id, disparador_datos, accion, accion_datos FROM flujos_trabajo
     WHERE empresa_id = $1 AND disparador = 'etiqueta_agregada' AND activo = true
     ORDER BY creado_en, id`,
    [empresaId]
  );

  // UN cliente = UNA llamada. Si las etiquetas nuevas activan varios flujos de llamar, solo se hace el del flujo más
  // antiguo (el primero que se creó); los demás no llaman otra vez al mismo cliente. Tampoco se encola otra llamada
  // mientras ese cliente ya tenga una pendiente.
  const coinciden = flujos.rows.filter(
    (f) =>
      f.accion === "llamar_contacto" &&
      Boolean(f.disparador_datos?.etiqueta) &&
      etiquetasNuevas.includes(f.disparador_datos.etiqueta as string)
  );
  if (coinciden.length === 0) return;
  const pendiente = await pool.query(
    "SELECT 1 FROM llamadas_programadas WHERE empresa_id = $1 AND contacto_id = $2 AND estado = 'pendiente' LIMIT 1",
    [empresaId, contactoId]
  );
  if (pendiente.rows.length > 0) return;

  for (const flujo of coinciden.slice(0, 1)) {

    try {
      const espera = retrasoMinutos(flujo.accion_datos);
      if (flujo.accion_datos.modo === "programada" && flujo.accion_datos.fecha) {
        await pool.query(
          `INSERT INTO llamadas_programadas (empresa_id, flujo_id, contacto_id, numero, fecha_programada)
           VALUES ($1, $2, $3, $4, $5)`,
          [empresaId, flujo.id, contactoId, numero, flujo.accion_datos.fecha]
        );
      } else if (espera > 0) {
        await pool.query(
          `INSERT INTO llamadas_programadas (empresa_id, flujo_id, contacto_id, numero, fecha_programada)
           VALUES ($1, $2, $3, $4, now() + ($5 || ' minutes')::interval)`,
          [empresaId, flujo.id, contactoId, numero, String(espera)]
        );
      } else {
        // Sin espera: entra a la cola de salida y sale ya si hay línea libre (respeta el tope de simultáneas y el horario).
        await encolarLlamadaIA({ empresaId, numero, flujoId: flujo.id, contactoId });
        await despacharColaIA();
      }
    } catch (err) {
      console.error(`[flujo ${flujo.id}] error ejecutando llamar_contacto:`, err);
    }
  }
}
