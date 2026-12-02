import { fileURLToPath } from "node:url";
import path from "node:path";
import { config } from "dotenv";

// El .env vive en la raíz del monorepo, no en backend/.
config({ path: path.join(path.dirname(fileURLToPath(import.meta.url)), "../../.env") });

import Fastify from "fastify";
import formbody from "@fastify/formbody";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import rateLimit from "@fastify/rate-limit";
import { healthRoutes } from "./routes/health.js";
import { webhooksTwilioRoutes } from "./routes/webhooks-twilio.js";
import { internalRoutes } from "./routes/internal.js";
import { llamadasRoutes } from "./routes/llamadas.js";
import { empresaRoutes } from "./routes/empresa.js";
import { llamadasSalientesRoutes } from "./routes/llamadas-salientes.js";
import { campanasRoutes } from "./routes/campanas.js";
import { resumenRoutes } from "./routes/resumen.js";
import { reportesRoutes } from "./routes/reportes.js";
import { contactosRoutes } from "./routes/contactos.js";
import { flujosTrabajoRoutes } from "./routes/flujos-trabajo.js";
import { promptsLlamadaRoutes } from "./routes/prompts-llamada.js";
import { agentesRoutes } from "./routes/agentes.js";
import { colasRoutes } from "./routes/colas.js";
import { enrutamientoRoutes } from "./routes/enrutamiento.js";
import { catalogoContactosRoutes } from "./routes/catalogo-contactos.js";
import { contextoTransferenciasRoutes } from "./routes/contexto-transferencias.js";
import { colaEsperaRoutes } from "./routes/cola-espera.js";
import { asignarColaAAsesoresLibres, expirarColaVencida } from "./lib/cola-espera.js";
import { expirarPresenciaInactiva } from "./lib/agentes.js";
import { ejecutarRespaldosCentralVencidos } from "./lib/respaldo-central.js";
import { authRoutes } from "./routes/auth.js";
import { rolesRoutes } from "./routes/roles.js";
import { auditoriaRoutes } from "./routes/auditoria.js";
import { monitoreoRoutes } from "./routes/monitoreo.js";
import { llamadasAgenteRoutes } from "./routes/llamadas-agente.js";
import { grabacionesRoutes } from "./routes/grabaciones.js";
import { webhooksExternosRoutes } from "./routes/webhooks-externos.js";
import { reglasApiRoutes } from "./routes/reglas-api.js";
import { colaLlamadasIARoutes } from "./routes/cola-llamadas-ia.js";
import { seguimientoRoutes } from "./routes/seguimiento.js";
import { almacenamientoRoutes } from "./routes/almacenamiento.js";
import { integracionesNubeRoutes } from "./routes/integraciones-nube.js";
import { procesarTickCampanas } from "./jobs/dispatcher-campanas.js";
import { procesarTickLlamadasProgramadas, procesarTickFlujosPendientes } from "./jobs/dispatcher-flujos.js";
import { limpiarGrabacionesVencidas } from "./jobs/limpiar-grabaciones.js";
import { limpiarLlamadasHuerfanas } from "./lib/limpieza-llamadas.js";

// Red de seguridad a nivel de proceso: sin esto, CUALQUIER excepción no
// capturada en CUALQUIER parte del código (incluidas librerías de
// terceros — ya pasó una vez con un stream de S3 sin error listener, ver
// grabaciones.ts) tumba el proceso ENTERO en silencio, cortando TODAS las
// llamadas activas en ese momento, no solo la que falló. Docker
// (restart: unless-stopped) lo vuelve a levantar solo, pero antes esto
// pasaba sin dejar rastro en los logs — ahora al menos queda registrado
// y el proceso sale de forma controlada (uncaughtException puede dejar
// estado interno inconsistente, así que la recomendación de Node es
// salir y dejar que el supervisor —acá, Docker— lo reinicie limpio, en vez
// de seguir corriendo en un estado desconocido).
process.on("uncaughtException", (err) => {
  console.error("[fatal] excepción no capturada — el proceso se reinicia:", err);
  process.exit(1);
});
process.on("unhandledRejection", (reason) => {
  console.error("[fatal] promesa rechazada sin capturar:", reason);
});

const app = Fastify({ logger: true });

// Twilio manda webhooks como application/x-www-form-urlencoded.
await app.register(formbody);

// Nada legítimo llama a este backend desde JS de navegador (el dashboard le
// pega desde su propio servidor, no desde el cliente) — así que no hay
// ningún origin que deba permitirse. Con origin:false el navegador bloquea
// solo cualquier fetch() cross-origin que alguien intente disparar contra
// esta API desde un sitio ajeno; los webhooks de Twilio y las llamadas
// servidor-a-servidor (voice-server, plataformas externas) no pasan por
// CORS (es una restricción de navegador, no de servidor) así que siguen
// funcionando igual.
await app.register(cors, { origin: false });

// Límite general contra abuso/fuerza bruta — generoso para no estorbar el
// tráfico normal del dashboard (todos los usuarios comparten la IP del
// contenedor al llamar desde el servidor). Los endpoints sensibles
// (login, PIN de agente, webhook externo) tienen además su propio límite
// más estricto, ver esas rutas.
await app.register(rateLimit, { max: 600, timeWindow: "1 minute" });

// Límite generoso: 5 min de audio a buena calidad no debería pasar de ~30MB.
await app.register(multipart, { limits: { fileSize: 30 * 1024 * 1024 } });

await app.register(healthRoutes);
await app.register(webhooksTwilioRoutes);
await app.register(internalRoutes);
await app.register(llamadasRoutes);
await app.register(empresaRoutes);
await app.register(llamadasSalientesRoutes);
await app.register(campanasRoutes);
await app.register(resumenRoutes);
await app.register(reportesRoutes);
await app.register(contactosRoutes);
await app.register(flujosTrabajoRoutes);
await app.register(promptsLlamadaRoutes);
await app.register(agentesRoutes);
await app.register(colasRoutes);
await app.register(enrutamientoRoutes);
await app.register(catalogoContactosRoutes);
await app.register(contextoTransferenciasRoutes);
await app.register(colaEsperaRoutes);
await app.register(authRoutes);
await app.register(rolesRoutes);
await app.register(auditoriaRoutes);
await app.register(monitoreoRoutes);
await app.register(llamadasAgenteRoutes);
await app.register(grabacionesRoutes);
await app.register(webhooksExternosRoutes);
await app.register(reglasApiRoutes);
await app.register(colaLlamadasIARoutes);
await app.register(seguimientoRoutes);
await app.register(almacenamientoRoutes);
await app.register(integracionesNubeRoutes);

const port = Number(process.env.PORT ?? 3001);

app
  .listen({ port, host: "0.0.0.0" })
  .then(() => app.log.info(`voz-ia-backend escuchando en :${port}`))
  .catch((err) => {
    app.log.error(err);
    process.exit(1);
  });

// Despachador de campañas: corre dentro del mismo proceso del backend (no
// es un worker separado) — revisa cada TICK_MS si hay contactos listos para
// llamar en campañas "en_curso".
const TICK_MS = Number(process.env.CAMPANAS_TICK_MS ?? 20_000);
const publicBaseUrl = process.env.PUBLIC_BASE_URL;

if (publicBaseUrl) {
  setInterval(() => {
    procesarTickCampanas(publicBaseUrl).catch((err) => {
      app.log.error(err, "Error en tick del despachador de campañas");
    });
  }, TICK_MS);
  app.log.info(`Despachador de campañas activo cada ${TICK_MS}ms`);

  // Llamadas programadas por flujos de trabajo ("se agrega una etiqueta" →
  // llamar en tal fecha/hora) — reusa el mismo intervalo que las campañas,
  // no hace falta uno más fino para esto.
  setInterval(() => {
    procesarTickLlamadasProgramadas().catch((err) => {
      app.log.error(err, "Error en tick del despachador de llamadas programadas");
    });
    procesarTickFlujosPendientes().catch((err) => {
      app.log.error(err, "Error en tick de flujos con tiempo de espera");
    });
    expirarColaVencida().catch((err) => {
      app.log.error(err, "Error en tick de la cola de espera");
    });
    expirarPresenciaInactiva().catch((err) => {
      app.log.error(err, "Error expirando la presencia de asesores inactivos");
    });
    ejecutarRespaldosCentralVencidos(publicBaseUrl).catch((err) => {
      app.log.error(err, "Error pasando llamadas sin atender a la central");
    });
    asignarColaAAsesoresLibres(publicBaseUrl).catch((err) => {
      app.log.error(err, "Error asignando la cola de espera a asesores libres");
    });
  }, TICK_MS);
} else {
  app.log.warn("PUBLIC_BASE_URL no configurado: despachador de campañas deshabilitado");
}

// Red de seguridad: cada minuto cierra en Twilio las llamadas que quedaron abiertas (asesor colgó y el cliente sigue,
// o al revés) — ver lib/limpieza-llamadas.ts.
setInterval(() => {
  limpiarLlamadasHuerfanas().catch((err) => app.log.error(err, "Error en la limpieza de llamadas abiertas"));
}, Number(process.env.LIMPIEZA_LLAMADAS_TICK_MS ?? 30_000));

// Limpieza de grabaciones vencidas (retención configurable por empresa,
// 30 días por defecto): corre una vez por hora, no hace falta más seguido.
const LIMPIEZA_GRABACIONES_TICK_MS = Number(process.env.LIMPIEZA_GRABACIONES_TICK_MS ?? 60 * 60 * 1000);
setInterval(() => {
  limpiarGrabacionesVencidas()
    .then(({ borradas }) => {
      if (borradas > 0) app.log.info(`Limpieza de grabaciones: ${borradas} archivo(s) vencido(s) borrado(s)`);
    })
    .catch((err) => app.log.error(err, "Error en limpieza de grabaciones vencidas"));
}, LIMPIEZA_GRABACIONES_TICK_MS);
