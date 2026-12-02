import type { FastifyInstance } from "fastify";
import { pool } from "../db/pool.js";
import { CODIGO_VALIDO } from "../lib/prompts-llamada.js";

/**
 * Biblioteca de prompts de las llamadas de IA (Configuración → Prompts de llamadas). Cada uno tiene un identificador
 * (`codigo`) que el sistema externo manda como `prompt_id` al pedir una llamada, sola o en lote.
 */
interface CuerpoPrompt {
  empresaId: string;
  codigo?: string;
  nombre?: string;
  descripcion?: string;
  contenido?: string;
  usar_prompt_generico?: boolean;
  activo?: boolean;
}

function validar(b: CuerpoPrompt, creando: boolean): string | null {
  if (creando && !CODIGO_VALIDO.test(b.codigo ?? "")) return "El identificador debe tener 2 a 60 caracteres: letras, números, guion o guion bajo (sin espacios).";
  if (!b.nombre?.trim()) return "El nombre es requerido.";
  if (!b.contenido?.trim()) return "El contenido del prompt es requerido.";
  if (b.contenido.length > 30000) return "El prompt no puede pasar de 30000 caracteres.";
  return null;
}

export async function promptsLlamadaRoutes(app: FastifyInstance) {
  app.get<{ Querystring: { empresaId?: string } }>("/api/prompts-llamada", async (req, reply) => {
    if (!req.query.empresaId) {
      reply.code(400).send({ error: "empresaId es requerido" });
      return;
    }
    const r = await pool.query(
      `SELECT p.id, p.codigo, p.nombre, p.descripcion, p.contenido, p.usar_prompt_generico, p.activo, p.creado_en, p.actualizado_en,
              (SELECT COUNT(*)::int FROM llamadas_webhook w
               WHERE w.empresa_id = p.empresa_id AND w.prompt_codigo = p.codigo AND w.creado_en > now() - interval '30 days') AS usos_30d
       FROM prompts_llamada p WHERE p.empresa_id = $1 ORDER BY p.activo DESC, p.nombre`,
      [req.query.empresaId]
    );
    reply.send({ prompts: r.rows });
  });

  app.post<{ Body: CuerpoPrompt }>("/api/prompts-llamada", async (req, reply) => {
    const b = req.body;
    if (!b.empresaId) {
      reply.code(400).send({ error: "empresaId es requerido" });
      return;
    }
    const error = validar(b, true);
    if (error) {
      reply.code(400).send({ error });
      return;
    }
    try {
      const r = await pool.query<{ id: string }>(
        `INSERT INTO prompts_llamada (empresa_id, codigo, nombre, descripcion, contenido, usar_prompt_generico, activo)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [b.empresaId, (b.codigo as string).trim(), (b.nombre as string).trim(), b.descripcion?.trim() || null, b.contenido, b.usar_prompt_generico === true, b.activo !== false]
      );
      reply.send({ ok: true, id: r.rows[0].id });
    } catch (err) {
      if ((err as { code?: string }).code === "23505") {
        reply.code(409).send({ error: `Ya existe un prompt con el identificador "${b.codigo}".` });
        return;
      }
      throw err;
    }
  });

  // El identificador (codigo) no se cambia después de creado: los sistemas externos ya lo están mandando.
  app.put<{ Params: { id: string }; Body: CuerpoPrompt }>("/api/prompts-llamada/:id", async (req, reply) => {
    const b = req.body;
    if (!b.empresaId) {
      reply.code(400).send({ error: "empresaId es requerido" });
      return;
    }
    const error = validar(b, false);
    if (error) {
      reply.code(400).send({ error });
      return;
    }
    const r = await pool.query(
      `UPDATE prompts_llamada SET nombre = $3, descripcion = $4, contenido = $5, usar_prompt_generico = $6, activo = $7, actualizado_en = now()
       WHERE id = $1 AND empresa_id = $2 RETURNING id`,
      [req.params.id, b.empresaId, (b.nombre as string).trim(), b.descripcion?.trim() || null, b.contenido, b.usar_prompt_generico === true, b.activo !== false]
    );
    if (r.rows.length === 0) {
      reply.code(404).send({ error: "no encontrado" });
      return;
    }
    reply.send({ ok: true });
  });

  app.delete<{ Params: { id: string }; Querystring: { empresaId?: string } }>("/api/prompts-llamada/:id", async (req, reply) => {
    if (!req.query.empresaId) {
      reply.code(400).send({ error: "empresaId es requerido" });
      return;
    }
    await pool.query("DELETE FROM prompts_llamada WHERE id = $1 AND empresa_id = $2", [req.params.id, req.query.empresaId]);
    reply.send({ ok: true });
  });
}
