import type { FastifyInstance } from "fastify";
import { pool } from "../db/pool.js";
import { clienteTwilioEmpresa, resolverDestinoSaliente } from "../lib/twilio-empresa.js";
import { registrarFallbackCentral } from "../lib/fallback-central.js";
import { normalizarNumero } from "../lib/telefono.js";
import { numeroPausado } from "../lib/pausas.js";
import { resolverPromptPorId } from "../lib/prompts-llamada.js";
import { obtenerVariablesEntrada, sanearMapaVariables, validarVariables } from "../lib/variables-entrada.js";

/**
 * CRUD de campañas de llamadas salientes masivas + su lista de contactos.
 * El envío real de llamadas lo hace jobs/dispatcher-campanas.ts, corriendo
 * en segundo plano; estas rutas solo administran el estado en la base.
 * Fase 1: sin auth todavía, mismo TODO que el resto de /api.
 */
export async function campanasRoutes(app: FastifyInstance) {
  app.get<{ Querystring: { empresaId?: string } }>("/api/campanas", async (req, reply) => {
    const { empresaId } = req.query;
    if (!empresaId) {
      reply.code(400).send({ error: "empresaId es requerido" });
      return;
    }

    // Los contactos de prueba (ver /probar más abajo) no cuentan en el
    // progreso real de la campaña — son llamadas de verificación, no envíos.
    const result = await pool.query(
      `SELECT
         c.id, c.nombre, c.etiqueta, c.estado, c.reintentos_max, c.horas_entre_reintentos, c.creado_en, c.programada_para,
         COUNT(cc.*) AS total_contactos,
         COUNT(cc.*) FILTER (WHERE cc.estado = 'completada') AS completados,
         COUNT(cc.*) FILTER (WHERE cc.estado = 'fallida') AS fallidos,
         COUNT(cc.*) FILTER (WHERE cc.estado = 'pendiente') AS pendientes,
         COUNT(cc.*) FILTER (WHERE cc.estado = 'llamando') AS llamando
       FROM campanas c
       LEFT JOIN campana_contactos cc ON cc.campana_id = c.id AND cc.es_prueba = false
       WHERE c.empresa_id = $1
       GROUP BY c.id
       ORDER BY c.creado_en DESC`,
      [empresaId]
    );

    reply.send({ campanas: result.rows });
  });

  app.post<{
    Body: {
      empresaId: string;
      nombre: string;
      contactos: { numero: string; nombre?: string; variables?: Record<string, unknown> }[];
      reintentosMax?: number;
      horasEntreReintentos?: number;
      guionOverride?: Record<string, unknown> | null;
      programadaPara?: string | null;
      etiqueta?: string | null;
      /** Identificador de un prompt de la biblioteca; reemplaza el guion de la campaña. */
      promptId?: string | null;
    };
  }>("/api/campanas", async (req, reply) => {
    const { empresaId, nombre, contactos, reintentosMax, horasEntreReintentos, guionOverride: guionManual, programadaPara, etiqueta, promptId } =
      req.body;

    let guionOverride = guionManual;
    if (promptId) {
      const p = await resolverPromptPorId(empresaId, promptId);
      if (!p) {
        reply.code(400).send({ error: `El prompt "${promptId}" no existe o está desactivado.` });
        return;
      }
      guionOverride = { prompt_personalizado: p.contenido };
    }

    if (!empresaId || !nombre || !contactos?.length) {
      reply.code(400).send({ error: "empresaId, nombre y al menos un contacto son requeridos" });
      return;
    }

    // Cuándo empieza (opcional): fecha con zona, no más de 90 días adelante. La campaña queda programada y arranca sola.
    if (programadaPara) {
      const d = new Date(programadaPara);
      if (Number.isNaN(d.getTime())) {
        reply.code(400).send({ error: "programadaPara no es una fecha válida (ISO 8601)" });
        return;
      }
      if (d.getTime() - Date.now() > 90 * 24 * 60 * 60 * 1000) {
        reply.code(400).send({ error: "La campaña no puede programarse a más de 90 días" });
        return;
      }
    }

    // Variables de cada fila: se exigen las obligatorias del panel y se revisa el formato, ANTES de crear nada.
    // Sin números repetidos ("809-555-1234" y "8095551234" son el mismo) ni basura sin dígitos suficientes: no se
    // le llama dos veces al mismo cliente ni se gastan intentos en números imposibles.
    const definidas = await obtenerVariablesEntrada(empresaId);
    const filasValidas: { numero: string; nombre: string | null; variables: Record<string, string> }[] = [];
    const problemas: string[] = [];
    const vistos = new Set<string>();
    contactos.forEach((c, i) => {
      if (!c.numero) return;
      const clave = normalizarNumero(c.numero);
      if (clave.replace(/\D/g, "").length < 7 || vistos.has(clave)) return;
      vistos.add(clave);
      const recibidas = sanearMapaVariables(c.variables);
      if (c.nombre && !recibidas.nombre) recibidas.nombre = c.nombre.trim().slice(0, 200);
      const v = validarVariables(definidas, recibidas);
      if (v.faltantes.length || v.invalidas.length) {
        const partes = [
          v.faltantes.length ? `falta ${v.faltantes.join(", ")}` : "",
          ...v.invalidas.map((x) => `${x.nombre} debe ser ${x.esperado}`),
        ].filter(Boolean);
        problemas.push(`fila ${i + 1} (${c.numero}): ${partes.join("; ")}`);
        return;
      }
      filasValidas.push({ numero: c.numero, nombre: recibidas.nombre ?? null, variables: v.completas });
    });
    if (problemas.length > 0) {
      reply.code(400).send({
        error: `${problemas.length} fila(s) no cumplen las variables de llamada: ${problemas.slice(0, 5).join(" | ")}${problemas.length > 5 ? " …" : ""}`,
      });
      return;
    }
    // Números en pausa (un flujo decidió no volver a llamarles): no entran a la campaña.
    let enPausa = 0;
    for (let i = filasValidas.length - 1; i >= 0; i--) {
      if (await numeroPausado(empresaId, filasValidas[i].numero)) {
        filasValidas.splice(i, 1);
        enPausa++;
      }
    }
    if (filasValidas.length === 0) {
      reply.code(400).send({
        error: enPausa > 0 ? `Los ${enPausa} número(s) están en pausa (no se les debe llamar); no hay a quién llamar.` : "No hay ningún número válido para llamar",
      });
      return;
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const campana = await client.query<{ id: string }>(
        `INSERT INTO campanas (empresa_id, nombre, reintentos_max, horas_entre_reintentos, guion_override, programada_para, etiqueta)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id`,
        [
          empresaId,
          nombre,
          reintentosMax ?? 2,
          horasEntreReintentos ?? 4,
          guionOverride ? JSON.stringify(guionOverride) : null,
          programadaPara || null,
          etiqueta?.trim() ? etiqueta.trim().slice(0, 60) : null,
        ]
      );
      const campanaId = campana.rows[0].id;

      for (const fila of filasValidas) {
        await client.query(
          `INSERT INTO campana_contactos (campana_id, empresa_id, numero, nombre, variables) VALUES ($1, $2, $3, $4, $5)`,
          [campanaId, empresaId, fila.numero, fila.nombre, JSON.stringify(fila.variables)]
        );
      }

      await client.query("COMMIT");
      reply.send({ ok: true, campanaId, omitidos_en_pausa: enPausa });
    } catch (err) {
      await client.query("ROLLBACK");
      app.log.error(err, "Error creando campaña");
      reply.code(500).send({ error: "No se pudo crear la campaña" });
    } finally {
      client.release();
    }
  });

  app.get<{ Params: { id: string } }>("/api/campanas/:id", async (req, reply) => {
    const { id } = req.params;

    const campana = await pool.query(
      `SELECT id, empresa_id, nombre, etiqueta, estado, reintentos_max, horas_entre_reintentos, guion_override, creado_en, programada_para
       FROM campanas WHERE id = $1`,
      [id]
    );
    if (campana.rows.length === 0) {
      reply.code(404).send({ error: "no encontrada" });
      return;
    }

    const contactos = await pool.query(
      `SELECT id, numero, nombre, estado, intentos, ultima_llamada_id, proximo_intento_en, creado_en
       FROM campana_contactos WHERE campana_id = $1 AND es_prueba = false ORDER BY creado_en`,
      [id]
    );

    reply.send({ campana: campana.rows[0], contactos: contactos.rows });
  });

  // Reporte agregado de la campaña: progreso + duración promedio de las
  // llamadas + distribución de satisfacción (según lo que clasificó el bot
  // al terminar cada llamada). Contactos de prueba quedan fuera, igual que
  // en el resto de las estadísticas de la campaña.
  app.get<{ Params: { id: string } }>("/api/campanas/:id/reporte", async (req, reply) => {
    const { id } = req.params;

    const campana = await pool.query("SELECT id FROM campanas WHERE id = $1", [id]);
    if (campana.rows.length === 0) {
      reply.code(404).send({ error: "no encontrada" });
      return;
    }

    const result = await pool.query(
      `SELECT
         COUNT(cc.*) AS total,
         COUNT(cc.*) FILTER (WHERE cc.estado = 'completada') AS completados,
         COUNT(cc.*) FILTER (WHERE cc.estado = 'fallida') AS fallidos,
         COUNT(cc.*) FILTER (WHERE cc.estado = 'pendiente') AS pendientes,
         COUNT(cc.*) FILTER (WHERE cc.estado = 'llamando') AS llamando,
         ROUND(AVG(l.duracion_segundos)) AS duracion_promedio_segundos,
         COUNT(t.*) FILTER (WHERE t.satisfaccion = 'positiva') AS satisfaccion_positiva,
         COUNT(t.*) FILTER (WHERE t.satisfaccion = 'neutral') AS satisfaccion_neutral,
         COUNT(t.*) FILTER (WHERE t.satisfaccion = 'negativa') AS satisfaccion_negativa
       FROM campana_contactos cc
       LEFT JOIN llamadas l ON l.id = cc.ultima_llamada_id
       LEFT JOIN transcripciones t ON t.llamada_id = l.id
       WHERE cc.campana_id = $1 AND cc.es_prueba = false`,
      [id]
    );

    reply.send({ reporte: result.rows[0] });
  });

  // Llamada de prueba: origina una llamada real con la IA usando el
  // guion_override de ESTA campaña (para verificar que suena bien antes de
  // lanzarla a todos los contactos). No se agrega a la lista de contactos
  // ni al progreso de la campaña — se marca es_prueba=true, y como el
  // despachador solo toma filas en estado 'pendiente', nunca la recoge sola.
  app.post<{ Params: { id: string }; Body: { numero: string } }>(
    "/api/campanas/:id/probar",
    async (req, reply) => {
      const { id } = req.params;
      const { numero } = req.body;

      if (!numero) {
        reply.code(400).send({ error: "numero es requerido" });
        return;
      }

      const campana = await pool.query<{ empresa_id: string }>(
        "SELECT empresa_id FROM campanas WHERE id = $1",
        [id]
      );
      if (campana.rows.length === 0) {
        reply.code(404).send({ error: "no encontrada" });
        return;
      }
      const { empresa_id: empresaId } = campana.rows[0];

      const publicBaseUrl = process.env.PUBLIC_BASE_URL;
      if (!publicBaseUrl) {
        reply.code(500).send({ error: "PUBLIC_BASE_URL no está configurado" });
        return;
      }

      const twilioEmpresa = await clienteTwilioEmpresa(empresaId);
      if (!twilioEmpresa) {
        reply.code(400).send({ error: "La empresa no tiene credenciales Twilio configuradas" });
        return;
      }

      const contactoPrueba = await pool.query<{ id: string }>(
        `INSERT INTO campana_contactos (campana_id, empresa_id, numero, estado, intentos, es_prueba, llamando_desde)
         VALUES ($1, $2, $3, 'llamando', 1, true, now())
         RETURNING id`,
        [id, empresaId, numero]
      );
      const campanaContactoId = contactoPrueba.rows[0].id;

      try {
        const { to, sendDigits, urlExtra, porCentralPropia } = resolverDestinoSaliente(
          numero,
          twilioEmpresa.centralPropia
        );
        const call = await twilioEmpresa.client.calls.create({
          to,
          from: twilioEmpresa.fromNumber,
          url: `${publicBaseUrl}/webhooks/twilio/voice-outbound?empresaId=${empresaId}&campanaContactoId=${campanaContactoId}${urlExtra}`,
          method: "POST",
          statusCallback: `${publicBaseUrl}/webhooks/twilio/call-status?campanaContactoId=${campanaContactoId}`,
          statusCallbackMethod: "POST",
          statusCallbackEvent: ["completed"],
          timeout: twilioEmpresa.timeoutTimbrado,
          timeLimit: Number(process.env.LLAMADA_TIME_LIMIT_SEGUNDOS ?? 7200),
          sendDigits,
        });

        registrarFallbackCentral(call.sid, porCentralPropia, {
          empresaId,
          numero,
          voiceUrl: `${publicBaseUrl}/webhooks/twilio/voice-outbound?empresaId=${empresaId}&campanaContactoId=${campanaContactoId}`,
          statusCallback: `${publicBaseUrl}/webhooks/twilio/call-status?campanaContactoId=${campanaContactoId}`,
        });

        app.log.info({ callSid: call.sid, numero, campanaId: id }, "Llamada de prueba de campaña originada");
        reply.send({ ok: true, callSid: call.sid });
      } catch (err) {
        await pool.query(`UPDATE campana_contactos SET estado = 'fallida' WHERE id = $1`, [campanaContactoId]);
        app.log.error({ err, numero, campanaId: id }, "Error originando llamada de prueba de campaña");
        reply.code(502).send({ error: "No se pudo originar la llamada de prueba", detalle: String(err) });
      }
    }
  );

  app.post<{ Params: { id: string } }>("/api/campanas/:id/iniciar", async (req, reply) => {
    const result = await pool.query(
      "UPDATE campanas SET estado = 'en_curso' WHERE id = $1 RETURNING id",
      [req.params.id]
    );
    if (result.rows.length === 0) {
      reply.code(404).send({ error: "no encontrada" });
      return;
    }
    reply.send({ ok: true });
  });

  app.post<{ Params: { id: string } }>("/api/campanas/:id/pausar", async (req, reply) => {
    const result = await pool.query(
      "UPDATE campanas SET estado = 'pausada' WHERE id = $1 RETURNING id",
      [req.params.id]
    );
    if (result.rows.length === 0) {
      reply.code(404).send({ error: "no encontrada" });
      return;
    }
    reply.send({ ok: true });
  });
}
