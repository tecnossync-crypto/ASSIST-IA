import Link from "next/link";
import { ChevronDown, Megaphone, Pause, Play, Plus, Rocket } from "lucide-react";
import { listarCampanas, listarPromptsLlamada, obtenerVariablesEntrada } from "@/lib/api";
import { formatFechaHora } from "@/lib/format";
import { crearCampanaAction, iniciarCampanaAction, pausarCampanaAction } from "./actions";
import { CampanaContactosInput } from "@/components/CampanaContactosInput";
import { CampanaCuandoEmpieza } from "@/components/CampanaCuandoEmpieza";
import { BotonAccion } from "@/components/BotonAccion";
import { EncabezadoPagina, EstadoVacio, InsigniaEstadoCampana, Metrica, TarjetaTabla, TH } from "@/components/ui";

const CAMPO =
  "w-full rounded-lg border border-edge bg-surface px-3 py-2 text-sm text-ink focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20";
const ETIQUETA = "text-sm font-medium text-ink-2";

export default async function CampanasPage({ searchParams }: { searchParams: Promise<{ error?: string; etiqueta?: string }> }) {
  const { error, etiqueta: filtroEtiqueta } = await searchParams;
  const [todas, variables, prompts] = await Promise.all([
    listarCampanas(),
    obtenerVariablesEntrada().catch(() => []),
    listarPromptsLlamada().catch(() => []),
  ]);
  const etiquetas = [...new Set(todas.map((c) => c.etiqueta).filter((e): e is string => Boolean(e)))].sort();
  const campanas = filtroEtiqueta ? todas.filter((c) => c.etiqueta === filtroEtiqueta) : todas;

  const activas = campanas.filter((c) => c.estado === "en_curso").length;
  const totalContactos = campanas.reduce((s, c) => s + Number(c.total_contactos), 0);
  const completados = campanas.reduce((s, c) => s + Number(c.completados), 0);

  return (
    <div className="flex flex-col gap-5">
      <EncabezadoPagina
        Icon={Megaphone}
        titulo="Campañas"
        descripcion="Llamadas salientes masivas con reintentos automáticos si no contestan."
      />

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-950 dark:text-red-200">
          No se creó la campaña: {error}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metrica Icon={Megaphone} etiqueta="Campañas" valor={campanas.length} />
        <Metrica Icon={Rocket} tono="verde" etiqueta="En curso" valor={activas} />
        <Metrica Icon={Play} tono="violeta" etiqueta="Contactos totales" valor={totalContactos} />
        <Metrica
          Icon={Pause}
          tono="ambar"
          etiqueta="Completados"
          valor={completados}
          detalle={totalContactos > 0 ? `${Math.round((completados / totalContactos) * 100)}% del total` : undefined}
        />
      </div>

      <details open={Boolean(error)} className="group rounded-xl border border-edge bg-surface shadow-sm">
        <summary className="flex cursor-pointer list-none select-none items-center justify-between gap-2 px-5 py-3.5">
          <span className="flex items-center gap-2.5 text-sm font-semibold text-ink">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300">
              <Plus size={16} />
            </span>
            Nueva campaña
          </span>
          <ChevronDown size={16} className="text-muted transition-transform group-open:rotate-180" />
        </summary>
        <form action={crearCampanaAction} className="flex flex-col gap-4 border-t border-edge p-5">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="nombre" className={ETIQUETA}>
              Nombre de la campaña
            </label>
            <input id="nombre" name="nombre" required placeholder="Ej: Cobros septiembre" className={CAMPO} />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="etiqueta" className={ETIQUETA}>
              Etiqueta del lote <span className="font-normal text-muted">(opcional)</span>
            </label>
            <input id="etiqueta" name="etiqueta" maxLength={60} placeholder="Ej: renovaciones-dic" className={CAMPO} />
            <p className="text-xs text-muted">Sirve para encontrar y filtrar este lote aquí y en el reporte de llamadas.</p>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="contactos" className={ETIQUETA}>
              Números a llamar
            </label>
            <CampanaContactosInput variables={variables} />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="reintentos_max" className={ETIQUETA}>
                Reintentos máximos
              </label>
              <input id="reintentos_max" name="reintentos_max" type="number" min={0} defaultValue={2} className={CAMPO} />
              <p className="text-xs text-muted">Cuántas veces más se llama a quien no contesta.</p>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="horas_entre_reintentos" className={ETIQUETA}>
                Horas entre reintentos
              </label>
              <input
                id="horas_entre_reintentos"
                name="horas_entre_reintentos"
                type="number"
                min={0.1}
                step={0.5}
                defaultValue={4}
                className={CAMPO}
              />
              <p className="text-xs text-muted">Espera entre un intento y el siguiente.</p>
            </div>
          </div>

          <CampanaCuandoEmpieza />

          {prompts.some((p) => p.activo) && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="prompt_id" className={ETIQUETA}>
                Prompt de la biblioteca <span className="font-normal text-muted">(opcional)</span>
              </label>
              <select id="prompt_id" name="prompt_id" defaultValue="" className={CAMPO}>
                <option value="">Usar el prompt general (o el guion de abajo)</option>
                {prompts
                  .filter((p) => p.activo)
                  .map((p) => (
                    <option key={p.id} value={p.codigo}>
                      {p.nombre} — {p.codigo}
                    </option>
                  ))}
              </select>
              <p className="text-xs text-muted">Si eliges uno, reemplaza el guion específico de abajo.</p>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="prompt_override" className={ETIQUETA}>
              Guion específico de esta campaña <span className="font-normal text-muted">(opcional)</span>
            </label>
            <textarea
              id="prompt_override"
              name="prompt_override"
              rows={3}
              placeholder="Si lo dejas vacío, usa el guion normal configurado en Configuración."
              className={`${CAMPO} font-mono text-xs leading-relaxed`}
            />
          </div>

          <button
            type="submit"
            className="ts-brand-button self-start rounded-lg px-5 py-2 text-sm font-medium text-white shadow shadow-indigo-500/30"
          >
            Crear campaña
          </button>
        </form>
      </details>

      {etiquetas.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted">Etiqueta:</span>
          <Link href="/campanas" className={`rounded-full px-2.5 py-1 ${!filtroEtiqueta ? "bg-indigo-600 text-white" : "bg-surface-2 text-ink-2 hover:bg-indigo-50"}`}>
            Todas
          </Link>
          {etiquetas.map((e) => (
            <Link
              key={e}
              href={`/campanas?etiqueta=${encodeURIComponent(e)}`}
              className={`rounded-full px-2.5 py-1 ${filtroEtiqueta === e ? "bg-indigo-600 text-white" : "bg-surface-2 text-ink-2 hover:bg-indigo-50"}`}
            >
              {e}
            </Link>
          ))}
        </div>
      )}

      <TarjetaTabla>
        <table className="w-full min-w-[680px] text-sm">
          <thead className="bg-surface-2 text-left text-muted">
            <tr>
              <th className={TH}>Campaña</th>
              <th className={TH}>Estado</th>
              <th className={`${TH} w-1/3`}>Progreso</th>
              <th className={TH}>Creada</th>
              <th className={TH}></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-edge">
            {campanas.map((c) => {
              const total = Number(c.total_contactos);
              const hechos = Number(c.completados);
              const fallidos = Number(c.fallidos);
              const pctOk = total > 0 ? (hechos / total) * 100 : 0;
              const pctFallo = total > 0 ? (fallidos / total) * 100 : 0;
              return (
                <tr key={c.id} className="transition-colors hover:bg-surface-2">
                  <td className="px-4 py-3">
                    <Link href={`/campanas/${c.id}`} className="font-medium text-indigo-700 hover:underline dark:text-indigo-300">
                      {c.nombre}
                    </Link>
                    {c.etiqueta && (
                      <Link
                        href={`/campanas?etiqueta=${encodeURIComponent(c.etiqueta)}`}
                        className="ml-2 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-500/10 dark:text-indigo-300"
                      >
                        {c.etiqueta}
                      </Link>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <InsigniaEstadoCampana estado={c.estado} />
                    {c.estado === "borrador" && c.programada_para && (
                      <p className="mt-1 text-xs text-muted">Empieza {formatFechaHora(c.programada_para)}</p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex h-1.5 overflow-hidden rounded-full bg-surface-2 ring-1 ring-edge">
                      <div className="bg-emerald-500" style={{ width: `${pctOk}%` }} />
                      <div className="bg-red-400" style={{ width: `${pctFallo}%` }} />
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      {hechos}/{total} completados{fallidos > 0 ? ` · ${fallidos} fallidos` : ""}
                    </p>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-muted">{formatFechaHora(c.creado_en)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    {c.estado === "en_curso" ? (
                      <BotonAccion
                        accion={pausarCampanaAction.bind(null, c.id)}
                        mensajeExito="Pausada."
                        className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800 transition-colors hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
                      >
                        Pausar
                      </BotonAccion>
                    ) : c.estado !== "completada" ? (
                      <BotonAccion
                        accion={iniciarCampanaAction.bind(null, c.id)}
                        mensajeExito="Iniciada."
                        className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 transition-colors hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300"
                      >
                        {c.estado === "borrador" ? "Iniciar" : "Reanudar"}
                      </BotonAccion>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {campanas.length === 0 && (
          <EstadoVacio
            Icon={Megaphone}
            titulo="Todavía no hay campañas"
            descripcion="Crea la primera con el botón «Nueva campaña»: eliges los números, los reintentos y la IA los llama."
          />
        )}
      </TarjetaTabla>
    </div>
  );
}
