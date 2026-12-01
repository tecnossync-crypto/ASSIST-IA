import { pool } from "../db/pool.js";
import { normalizarNumero } from "./telefono.js";

const CAMPOS_DEDICADOS = new Set(["nombre", "apellido"]);

/**
 * La plataforma ya NO registra clientes por su cuenta: solo recibe información y dispara llamadas. Por eso las llamadas,
 * los webhooks y los flujos dejaron de crear filas en `contactos`. La tabla se conserva únicamente porque ahí viven los
 * seguimientos (ver `asegurarContactoParaSeguimiento`) y los datos viejos hasta que se decida borrarlos.
 */

/**
 * Antes creaba o actualizaba el perfil del contacto con cada dato capturado. Ahora SOLO actualiza si la fila ya existe
 * (contactos anteriores o con seguimiento); nunca crea una nueva.
 */
export async function upsertContacto(empresaId: string, numeroCrudo: string, campo: string, valor: string) {
  const numero = normalizarNumero(numeroCrudo);
  const campoNormalizado = campo.trim().toLowerCase();

  if (campoNormalizado === "nombre" || campoNormalizado === "apellido") {
    // Los nombres de columna salen de la lista fija de arriba, no del usuario.
    await pool.query(
      `UPDATE contactos SET ${campoNormalizado} = $3, actualizado_en = now() WHERE empresa_id = $1 AND numero = $2`,
      [empresaId, numero, valor]
    );
    return;
  }

  if (!CAMPOS_DEDICADOS.has(campoNormalizado)) {
    await pool.query(
      `UPDATE contactos SET datos = datos || jsonb_build_object($3::text, $4::text), actualizado_en = now()
       WHERE empresa_id = $1 AND numero = $2`,
      [empresaId, numero, campo, valor]
    );
  }
}

/** Ya no crea contactos: las llamadas no dejan perfil. Se mantiene para no tocar cada llamada. */
export async function asegurarContacto(_empresaId: string, _numeroCrudo: string) {
  // Intencionalmente vacío.
}

/** Crea la fila mínima que necesita un seguimiento (los seguimientos viven en la tabla `contactos`). */
export async function asegurarContactoParaSeguimiento(empresaId: string, numeroCrudo: string) {
  const numero = normalizarNumero(numeroCrudo);
  await pool.query(
    `INSERT INTO contactos (empresa_id, numero) VALUES ($1, $2)
     ON CONFLICT (empresa_id, numero) DO NOTHING`,
    [empresaId, numero]
  );
}
