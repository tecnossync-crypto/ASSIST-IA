import { pool } from "../db/pool.js";
import { urlFirmadaGrabacion } from "./storage.js";

/** Datos que el cliente ve de una llamada cuando la plataforma le avisa a su sistema (flujo "enviar resultado"). */
export interface ConfigWebhookResultado {
  url?: string;
  clave_api?: string;
  incluir_transcripcion?: boolean | string;
}

/** Solo https hacia un servidor público: así un flujo no puede apuntar a la red interna del servidor. */
export function validarUrlWebhook(crudo: string): string | null {
  let u: URL;
  try {
    u = new URL(crudo);
  } catch {
    return "La dirección no es válida (ej. https://tu-sistema.com/llamadas/resultado).";
  }
  if (u.protocol !== "https:") return "La dirección debe empezar con https://";
  const h = u.hostname.toLowerCase();
  const privada =
    h === "localhost" ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
    h === "[::1]" ||
    !h.includes(".");
  return privada ? "La dirección debe ser un servidor público (no localhost ni una red interna)." : null;
}

/**
 * Arma lo que se le manda al sistema del cliente: cómo terminó la llamada, lo que se hizo con ella (resumen, datos que
 * el bot capturó, grabación) y lo que el propio cliente mandó al pedirla (`referencia` y `variables`), para que pueda
 * relacionarla con su registro sin que la plataforma guarde clientes.
 */
export async function armarResultadoLlamada(llamadaId: string, disparador: string, incluirTranscripcion: boolean) {
  const l = await pool.query(
    `SELECT l.id, l.call_sid, l.direccion, l.numero_origen, l.numero_destino, l.estado, l.transferida,
            l.resultado_automatico, l.duracion_segundos, l.iniciada_en, l.finalizada_en
     FROM llamadas l WHERE l.id = $1`,
    [llamadaId]
  );
  const llamada = l.rows[0];
  if (!llamada) throw new Error("La llamada ya no existe");

  const [pedido, campana, transcripcion, grabacion, datos] = await Promise.all([
    pool.query(
      `SELECT referencia, variables, origen, intento FROM llamadas_webhook WHERE call_sid = $1 ORDER BY creado_en DESC LIMIT 1`,
      [llamada.call_sid]
    ),
    pool.query(
      `SELECT cc.variables, c.nombre AS campana FROM llamadas l
       JOIN campana_contactos cc ON cc.id = l.campana_contacto_id JOIN campanas c ON c.id = cc.campana_id
       WHERE l.id = $1`,
      [llamadaId]
    ),
    pool.query(
      `SELECT texto_completo, resumen_motivo, resumen_solicitud, resumen_resultado, accion_pendiente, interes
       FROM transcripciones WHERE llamada_id = $1 ORDER BY creado_en DESC LIMIT 1`,
      [llamadaId]
    ),
    pool.query(`SELECT url_storage, duracion_segundos FROM grabaciones WHERE llamada_id = $1 ORDER BY creado_en DESC LIMIT 1`, [
      llamadaId,
    ]),
    pool.query(`SELECT campo, valor FROM datos_llamada WHERE llamada_id = $1 ORDER BY creado_en`, [llamadaId]),
  ]);

  let grabacionUrl: string | null = null;
  if (grabacion.rows[0]) {
    // 7 días es lo máximo que permite una URL firmada.
    grabacionUrl = await urlFirmadaGrabacion(grabacion.rows[0].url_storage, 7 * 24 * 3600).catch(() => null);
  }
  const t = transcripcion.rows[0];
  const cliente = llamada.direccion === "entrante" ? llamada.numero_origen : llamada.numero_destino;

  return {
    evento: "llamada_finalizada",
    resultado: disparador, // llamada_completada | llamada_transferida | llamada_no_contesta
    llamada_id: llamada.id,
    numero: cliente,
    direccion: llamada.direccion,
    estado: llamada.estado,
    transferida: Boolean(llamada.transferida),
    resultado_automatico: llamada.resultado_automatico,
    duracion_segundos: llamada.duracion_segundos,
    iniciada_en: llamada.iniciada_en,
    finalizada_en: llamada.finalizada_en,
    referencia: pedido.rows[0]?.referencia ?? null,
    intento: pedido.rows[0]?.intento ?? null,
    variables: pedido.rows[0]?.variables ?? campana.rows[0]?.variables ?? {},
    ...(campana.rows[0] ? { campana: campana.rows[0].campana } : {}),
    datos_capturados: Object.fromEntries(datos.rows.map((d: { campo: string; valor: string }) => [d.campo, d.valor])),
    interes: t?.interes ?? null,
    resumen: t
      ? { motivo: t.resumen_motivo, solicitud: t.resumen_solicitud, resultado: t.resumen_resultado, accion_pendiente: t.accion_pendiente }
      : null,
    grabacion_url: grabacionUrl,
    grabacion_url_vigencia_dias: grabacionUrl ? 7 : null,
    ...(incluirTranscripcion ? { transcripcion: t?.texto_completo ?? null } : {}),
  };
}

/** Manda el resultado al sistema del cliente. 3 intentos (con espera corta); si todos fallan lanza el error. */
export async function enviarResultadoLlamada(
  config: ConfigWebhookResultado,
  ctx: { llamadaId: string | null; disparador: string }
): Promise<void> {
  if (!config.url) throw new Error("El flujo no tiene dirección de destino");
  const errorUrl = validarUrlWebhook(config.url);
  if (errorUrl) throw new Error(errorUrl);
  if (!ctx.llamadaId) throw new Error("No hay llamada que reportar");

  const cuerpo = JSON.stringify(
    await armarResultadoLlamada(ctx.llamadaId, ctx.disparador, config.incluir_transcripcion === true || config.incluir_transcripcion === "true")
  );
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (config.clave_api) headers["x-api-key"] = config.clave_api;

  let ultimoError = "";
  for (let intento = 1; intento <= 3; intento++) {
    try {
      const res = await fetch(config.url, { method: "POST", headers, body: cuerpo, signal: AbortSignal.timeout(10_000), redirect: "manual" });
      if (res.ok) return;
      ultimoError = `HTTP ${res.status}`;
    } catch (err) {
      ultimoError = err instanceof Error ? err.message : String(err);
    }
    if (intento < 3) await new Promise((r) => setTimeout(r, intento * 2000));
  }
  throw new Error(`No se pudo entregar el resultado a ${new URL(config.url).host}: ${ultimoError}`);
}
