"use client";

import { useMemo, useState } from "react";
import { parseTablaLlamadas } from "@/lib/csv";
import type { VariableEntrada } from "@/lib/api";
import { ImportarLlamadasCSV } from "./ImportarLlamadasCSV";

/**
 * Lista de la campaña: números con sus datos. La primera línea puede ser el encabezado (numero, nombre, aseguradora,
 * vencimiento…): cada columna extra es una variable de esa llamada. Muestra qué entendió y avisa si falta alguna
 * variable obligatoria de Configuración → Variables de llamada.
 */
export function CampanaContactosInput({ variables }: { variables: VariableEntrada[] }) {
  const [valor, setValor] = useState("");
  const tabla = useMemo(() => parseTablaLlamadas(valor), [valor]);

  const faltantes = variables.filter((v) => v.obligatoria && tabla.filas.length > 0 && !tabla.columnas.includes(v.nombre));
  const extras = tabla.columnas.filter((c) => !variables.some((v) => v.nombre === c));
  const ejemploEncabezado = ["numero", "nombre", ...variables.slice(0, 3).map((v) => v.nombre)].join(",");

  return (
    <div className="flex flex-col gap-2">
      <textarea
        id="contactos"
        name="contactos"
        required
        rows={7}
        value={valor}
        onChange={(e) => setValor(e.target.value)}
        placeholder={`${ejemploEncabezado}\n+18095551234,Juan Pérez${variables.slice(0, 3).map(() => ",...").join("")}`}
        className="rounded-md border border-edge px-3 py-2 font-mono text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
      />
      <ImportarLlamadasCSV onImportar={setValor} />

      {tabla.filas.length > 0 && (
        <div className="flex flex-col gap-1 rounded-md bg-surface-2 p-2.5 text-xs text-ink-2">
          <p>
            <b>{tabla.filas.length}</b> número(s).{" "}
            {tabla.columnas.length > 0 ? (
              <>
                Variables de cada llamada:{" "}
                {tabla.columnas.map((c) => (
                  <code key={c} className="mr-1 rounded bg-surface px-1 py-0.5 font-mono">{`{{${c}}}`}</code>
                ))}
              </>
            ) : (
              "Sin variables: solo el número."
            )}
          </p>
          {faltantes.length > 0 && (
            <p className="text-red-600">
              Falta la columna obligatoria: {faltantes.map((v) => v.nombre).join(", ")}. La campaña no se creará sin ella.
            </p>
          )}
          {extras.length > 0 && variables.length > 0 && (
            <p className="text-muted">No están en Variables de llamada (igual se usan): {extras.join(", ")}.</p>
          )}
        </div>
      )}

      <p className="text-xs text-muted">
        Una línea por número. Con encabezado (<span className="font-mono">numero,nombre,aseguradora,…</span>) cada columna
        extra queda como variable para el prompt. Sin encabezado: número o número, nombre. Desde Excel: Guardar como CSV.
      </p>
    </div>
  );
}
