import { MessageSquareText, Plus, ChevronDown } from "lucide-react";
import { listarPromptsLlamada, obtenerVariablesEntrada } from "@/lib/api";
import { ConfiguracionHeader } from "@/components/ConfiguracionHeader";
import { FormularioPrompt } from "@/components/FormularioPrompt";
import { CopiarTexto } from "@/components/CopiarTexto";
import { BotonAccion } from "@/components/BotonAccion";
import { eliminarPromptAction } from "./actions";

export default async function PromptsPage() {
  const [prompts, variables] = await Promise.all([listarPromptsLlamada().catch(() => []), obtenerVariablesEntrada().catch(() => [])]);
  const ejemplo = prompts.find((p) => p.activo)?.codigo ?? "renovacion-auto";

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <ConfiguracionHeader
        Icon={MessageSquareText}
        titulo="Prompts de llamadas"
        descripcion="Cada prompt tiene un identificador. Tu sistema manda cuál usar en cada llamada con prompt_id."
      />

      <section className="rounded-xl border border-edge bg-surface p-5">
        <h2 className="text-sm font-semibold text-ink">Cómo se usa</h2>
        <p className="mt-1 text-sm text-muted">
          Al pedir una llamada (sola o en lote) agrega el identificador. Si no mandas <span className="font-mono">prompt_id</span>, se usa la
          regla de API que coincida o el prompt general de Inteligencia Artificial.
        </p>
        <pre className="mt-3 overflow-x-auto rounded-lg border border-edge bg-surface-2 p-3 text-xs text-ink-2">{`{
  "numero": "+18095551234",
  "nombre": "María Pérez",
  "prompt_id": "${ejemplo}",
  "variables": { "aseguradora": "Mapfre", "vencimiento": "15 de diciembre" }
}`}</pre>
        <p className="mt-2 text-xs text-muted">
          En un lote, <span className="font-mono">prompt_id</span> puede ir arriba (vale para todos) o dentro de cada llamada. Si el
          identificador no existe o está desactivado, la solicitud se rechaza con error 400.
        </p>
      </section>

      <details className="group rounded-xl border border-edge bg-surface shadow-sm" open={prompts.length === 0}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-5 py-3.5">
          <span className="flex items-center gap-2.5 text-sm font-semibold text-ink">
            <Plus size={16} className="text-indigo-600" />
            Nuevo prompt
          </span>
          <ChevronDown size={16} className="text-muted transition-transform group-open:rotate-180" />
        </summary>
        <div className="border-t border-edge p-5">
          <FormularioPrompt variables={variables} />
        </div>
      </details>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-ink-2">Tus prompts ({prompts.length})</h2>
        {prompts.length === 0 && (
          <p className="rounded-xl border border-dashed border-edge p-5 text-sm text-muted">Todavía no hay prompts. Crea el primero arriba.</p>
        )}
        {prompts.map((p) => (
          <details key={p.id} className="group rounded-xl border border-edge bg-surface shadow-sm">
            <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-3.5">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-semibold text-ink">{p.nombre}</p>
                  {!p.activo && (
                    <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted">Desactivado</span>
                  )}
                </div>
                <p className="mt-0.5 truncate text-xs text-muted">
                  {p.descripcion || p.contenido.slice(0, 110)}
                  {p.usos_30d > 0 ? ` · ${p.usos_30d} uso(s) en 30 días` : ""}
                </p>
              </div>
              <ChevronDown size={16} className="flex-shrink-0 text-muted transition-transform group-open:rotate-180" />
            </summary>
            <div className="flex flex-col gap-4 border-t border-edge p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-muted">
                  prompt_id: <CopiarTexto texto={p.codigo} />
                </div>
                <BotonAccion
                  accion={eliminarPromptAction.bind(null, p.id, p.codigo)}
                  mensajeExito="Prompt eliminado."
                  mensajeConfirmar={`¿Eliminar el prompt "${p.nombre}"? Las solicitudes que manden prompt_id="${p.codigo}" darán error.`}
                >
                  Eliminar
                </BotonAccion>
              </div>
              <FormularioPrompt prompt={p} variables={variables} />
            </div>
          </details>
        ))}
      </section>
    </div>
  );
}
