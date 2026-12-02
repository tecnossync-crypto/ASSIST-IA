"use client";

import { FormConFeedback } from "./FormConFeedback";
import { guardarPromptAction } from "@/app/(app)/configuracion/prompts/actions";
import type { PromptLlamada, VariableEntrada } from "@/lib/api";

const campo =
  "w-full rounded-lg border border-edge bg-surface px-3 py-2 text-sm text-ink focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20";

/** Crear (sin `prompt`) o editar un prompt de la biblioteca. El identificador no se cambia después de creado. */
export function FormularioPrompt({ prompt, variables }: { prompt?: PromptLlamada; variables: VariableEntrada[] }) {
  return (
    <FormConFeedback
      action={guardarPromptAction}
      submitLabel={prompt ? "Guardar cambios" : "Crear prompt"}
      mensajeExito={prompt ? "Prompt guardado." : "Prompt creado."}
      className="flex flex-col gap-4"
    >
      {prompt && <input type="hidden" name="id" value={prompt.id} />}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-ink-2">Identificador (prompt_id)</label>
          {prompt ? (
            <input value={prompt.codigo} readOnly className={`${campo} bg-surface-2 font-mono text-muted`} />
          ) : (
            <input name="codigo" required minLength={2} maxLength={60} pattern="[a-zA-Z0-9_\-]+" placeholder="renovacion-auto" className={`${campo} font-mono`} />
          )}
          <p className="text-xs text-muted">
            {prompt ? "No se puede cambiar: tus sistemas ya lo mandan." : "Letras, números, guion y guion bajo. Es lo que tu sistema manda para elegir este prompt."}
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-ink-2">Nombre</label>
          <input name="nombre" required defaultValue={prompt?.nombre} placeholder="Renovación de seguro de auto" className={campo} />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-sm font-medium text-ink-2">
          Descripción <span className="font-normal text-muted">(opcional)</span>
        </label>
        <input name="descripcion" defaultValue={prompt?.descripcion ?? ""} placeholder="Cuándo se usa este prompt" className={campo} />
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-sm font-medium text-ink-2">Prompt</label>
        <textarea
          name="contenido"
          required
          rows={10}
          maxLength={30000}
          defaultValue={prompt?.contenido}
          placeholder={"Eres un asistente de Seguros VRA. Llamas a {{nombre}} para recordarle la renovación de su póliza de {{aseguradora}}…"}
          className={`${campo} font-mono text-xs leading-relaxed`}
        />
        {variables.length > 0 ? (
          <p className="text-xs text-muted">
            Variables que puedes usar:{" "}
            {variables.map((v) => (
              <code key={v.nombre} className="mr-1 rounded bg-surface-2 px-1 py-0.5 font-mono">{`{{${v.nombre}}}`}</code>
            ))}
            y <code className="rounded bg-surface-2 px-1 py-0.5 font-mono">{"{{nombre}}"}</code>.
          </p>
        ) : (
          <p className="text-xs text-muted">
            Usa <code className="rounded bg-surface-2 px-1 py-0.5 font-mono">{"{{variable}}"}</code> para datos de cada llamada (se definen en Variables de llamada).
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-2">
        <label className="flex items-center gap-2">
          <input type="checkbox" name="activo" defaultChecked={prompt?.activo ?? true} />
          Activo (si lo desactivas, pedirlo por prompt_id da error)
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="usar_prompt_generico" defaultChecked={prompt?.usar_prompt_generico ?? false} />
          Si el cliente pregunta algo que no cubre, usar también el prompt general
        </label>
      </div>
    </FormConFeedback>
  );
}
