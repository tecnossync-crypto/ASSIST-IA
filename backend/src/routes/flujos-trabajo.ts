import type { FastifyInstance } from "fastify";
import { pool } from "../db/pool.js";
import { validarUrlWebhook } from "../lib/webhook-resultado.js";

/**
 * CRUD de flujos de trabajo: reglas "cuando termina una llamada así, hacer
 * esto" (agregar etiqueta o crear una solicitud de seguimiento). La
 * ejecución real vive en lib/flujos-trabajo.ts, llamada desde el webhook
 * de call-status. Fase 1: sin auth todavía, mismo TODO que el resto de /api.
 */
export async function flujosTrabajoRoutes(app: FastifyInstance) {
  app.get<{ Querystring: { empresaId?: string } }>("/api/flujos-trabajo", async (req, reply) => {
    const { empresaId } = req.query;
    if (!empresaId) {
      reply.code(400).send({ error: "empresaId es requerido" });
      return;
    }

    const result = await pool.query(
      `SELECT id, nombre, disparador, disparador_datos, accion, accion_datos, activo, creado_en
       FROM flujos_trabajo WHERE empresa_id = $1 ORDER BY creado_en DESC`,
      [empresaId]
    );
    reply.send({ flujos: result.rows });
  });

  app.post<{
    Body: {
      empresaId: string;
      nombre: string;
      disparador: string;
      disparadorDatos?: Record<string, string>;
      accion: string;
      accionDatos: Record<string, string>;
    };
  }>("/api/flujos-trabajo", async (req, reply) => {
    const { empresaId, nombre, disparador, disparadorDatos, accion, accionDatos } = req.body;

    if (!empresaId || !nombre || !disparador || !accion) {
      reply.code(400).send({ error: "empresaId, nombre, disparador y accion son requeridos" });
      return;
    }

    if (accion === "enviar_webhook") {
      const errorUrl = validarUrlWebhook(String(accionDatos?.url ?? ""));
      if (errorUrl) {
        reply.code(400).send({ error: errorUrl });
        return;
      }
    }

    const result = await pool.query<{ id: string }>(
      `INSERT INTO flujos_trabajo (empresa_id, nombre, disparador, disparador_datos, accion, accion_datos)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [empresaId, nombre, disparador, JSON.stringify(disparadorDatos ?? {}), accion, JSON.stringify(accionDatos ?? {})]
    );
    reply.send({ ok: true, id: result.rows[0].id });
  });

  // Números a los que ya no se debe llamar (los llena el flujo "pausar número").
  app.get<{ Querystring: { empresaId?: string } }>("/api/numeros-pausados", async (req, reply) => {
    if (!req.query.empresaId) {
      reply.code(400).send({ error: "empresaId es requerido" });
      return;
    }
    const r = await pool.query(
      `SELECT id, numero, hasta, motivo, creado_en FROM numeros_pausados
       WHERE empresa_id = $1 AND (hasta IS NULL OR hasta > now()) ORDER BY creado_en DESC LIMIT 500`,
      [req.query.empresaId]
    );
    reply.send({ pausados: r.rows });
  });

  app.delete<{ Params: { id: string }; Querystring: { empresaId?: string } }>("/api/numeros-pausados/:id", async (req, reply) => {
    if (!req.query.empresaId) {
      reply.code(400).send({ error: "empresaId es requerido" });
      return;
    }
    await pool.query("DELETE FROM numeros_pausados WHERE id = $1 AND empresa_id = $2", [req.params.id, req.query.empresaId]);
    reply.send({ ok: true });
  });

  app.post<{ Params: { id: string } }>("/api/flujos-trabajo/:id/activar", async (req, reply) => {
    await pool.query("UPDATE flujos_trabajo SET activo = true WHERE id = $1", [req.params.id]);
    reply.send({ ok: true });
  });

  app.post<{ Params: { id: string } }>("/api/flujos-trabajo/:id/desactivar", async (req, reply) => {
    await pool.query("UPDATE flujos_trabajo SET activo = false WHERE id = $1", [req.params.id]);
    reply.send({ ok: true });
  });

  app.delete<{ Params: { id: string } }>("/api/flujos-trabajo/:id", async (req, reply) => {
    await pool.query("DELETE FROM flujos_trabajo WHERE id = $1", [req.params.id]);
    reply.send({ ok: true });
  });
}
