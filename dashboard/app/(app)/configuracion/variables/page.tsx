import { Braces } from "lucide-react";
import { obtenerVariablesEntrada } from "@/lib/api";
import { ConfiguracionHeader } from "@/components/ConfiguracionHeader";
import { EditorVariablesEntrada } from "@/components/EditorVariablesEntrada";
import { FormConFeedback } from "@/components/FormConFeedback";
import { guardarVariablesAction } from "./actions";

export default async function VariablesPage() {
  // Si el backend aún no está desplegado, la pantalla igual carga vacía.
  const variables = await obtenerVariablesEntrada().catch(() => []);

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <ConfiguracionHeader
        Icon={Braces}
        titulo="Variables de llamada"
        descripcion="Los datos que tu sistema manda con cada solicitud de llamada y que el bot usa en el prompt."
      />

      <FormConFeedback action={guardarVariablesAction} className="flex flex-col gap-6">
        <section className="rounded-lg border border-edge bg-surface p-5">
          <p className="mb-4 text-xs text-muted">
            La plataforma no guarda clientes: cada solicitud trae sus propios datos. Define aquí cuáles esperas. Las
            marcadas como obligatorias hacen que la solicitud se rechace (error 400, con el nombre de lo que falta) si no
            llegan; las opcionales que no lleguen quedan vacías en el prompt. Si tu sistema manda otras variables que no
            están en la lista, también se aceptan y puedes usarlas en el prompt.
          </p>
          <EditorVariablesEntrada valorInicial={variables} />
        </section>
      </FormConFeedback>
    </div>
  );
}
