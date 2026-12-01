"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { sanearApiName, type VariableEntrada, type TipoVariableEntrada } from "@/lib/api";

const TIPOS: { valor: TipoVariableEntrada; label: string }[] = [
  { valor: "texto", label: "Texto" },
  { valor: "numero", label: "Número" },
  { valor: "fecha", label: "Fecha" },
];

const campo =
  "rounded-md border border-edge bg-surface px-2.5 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500";

/**
 * Editor de las variables que el CRM manda con cada solicitud de llamada. Cada una es una clave técnica
 * (la que se usa como {{clave}} en el prompt), un tipo para validar, si es obligatoria y un ejemplo.
 * Abajo muestra el JSON de ejemplo que el cliente debe enviar. Serializa a un input hidden con JSON.
 */
export function EditorVariablesEntrada({ valorInicial }: { valorInicial: VariableEntrada[] }) {
  const [variables, setVariables] = useState<VariableEntrada[]>(valorInicial);

  function actualizar(i: number, cambio: Partial<VariableEntrada>) {
    setVariables((prev) => prev.map((v, idx) => (idx === i ? { ...v, ...cambio } : v)));
  }

  const validas = variables.filter((v) => v.nombre.trim());
  const ejemplo = JSON.stringify(
    {
      numero: "+18095551234",
      nombre: "María Pérez",
      variables: Object.fromEntries(validas.map((v) => [v.nombre.trim(), v.ejemplo || (v.tipo === "numero" ? "0" : "...")])),
    },
    null,
    2
  );

  return (
    <div className="flex flex-col gap-3">
      <input type="hidden" name="variables_json" value={JSON.stringify(variables)} />

      {variables.length > 0 && (
        <div className="flex flex-col gap-3">
          {variables.map((v, i) => (
            <div key={i} className="flex flex-col gap-2 rounded-md border border-edge bg-surface-2/40 p-3">
              <div className="flex flex-wrap gap-2">
                <input
                  value={v.nombre}
                  onChange={(e) => actualizar(i, { nombre: sanearApiName(e.target.value) })}
                  placeholder="clave_tecnica (ej: aseguradora)"
                  className={`${campo} min-w-[10rem] flex-1 font-mono`}
                />
                <input
                  value={v.etiqueta}
                  onChange={(e) => actualizar(i, { etiqueta: e.target.value })}
                  placeholder="Nombre legible (ej: Aseguradora)"
                  className={`${campo} min-w-[10rem] flex-1`}
                />
                <select
                  value={v.tipo}
                  onChange={(e) => actualizar(i, { tipo: e.target.value as TipoVariableEntrada })}
                  className={campo}
                >
                  {TIPOS.map((t) => (
                    <option key={t.valor} value={t.valor}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setVariables(variables.filter((_, idx) => idx !== i))}
                  className="rounded-md p-2 text-muted hover:bg-surface hover:text-red-600"
                  aria-label="Quitar variable"
                >
                  <Trash2 size={14} />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={v.ejemplo}
                  onChange={(e) => actualizar(i, { ejemplo: e.target.value })}
                  placeholder="Ejemplo (ej: Seguros Universal)"
                  className={`${campo} min-w-[10rem] flex-1`}
                />
                <input
                  value={v.descripcion}
                  onChange={(e) => actualizar(i, { descripcion: e.target.value })}
                  placeholder="Para qué se usa (opcional)"
                  className={`${campo} min-w-[10rem] flex-1`}
                />
                <label className="flex items-center gap-1.5 text-xs text-ink-2">
                  <input
                    type="checkbox"
                    checked={v.obligatoria}
                    onChange={(e) => actualizar(i, { obligatoria: e.target.checked })}
                  />
                  Obligatoria
                </label>
              </div>
              {v.nombre.trim() && (
                <p className="text-xs text-muted">
                  En el prompt: <code className="rounded bg-surface px-1 py-0.5 font-mono">{`{{${v.nombre.trim()}}}`}</code>
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() =>
          setVariables([...variables, { nombre: "", etiqueta: "", tipo: "texto", obligatoria: false, ejemplo: "", descripcion: "" }])
        }
        className="flex w-fit items-center gap-1.5 rounded-md border border-dashed border-edge px-3 py-1.5 text-sm text-ink-2 hover:border-indigo-400 hover:text-indigo-700"
      >
        <Plus size={14} />
        Agregar variable
      </button>

      <div className="flex flex-col gap-1.5">
        <p className="text-xs font-medium text-ink-2">Así debe mandarlas tu sistema (dentro de &quot;variables&quot;):</p>
        <pre className="overflow-x-auto rounded-md border border-edge bg-surface-2 p-3 text-xs text-ink-2">{ejemplo}</pre>
      </div>
    </div>
  );
}
