import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import apiRouter from "./router/api.js";
import { appRouter } from "./trpc/root.router.js";
import { createContext } from "./trpc/context.js";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { markdownService, markdownWatcher } from "./features/markdown/markdown.instance.js";

const app = express();
const PORT = process.env.PORT || 8080;
const HOST_NAME = process.env.HOST_NAME || "localhost";
const allowedOrigins = new Set((process.env.CLIENT_ORIGIN ?? "http://localhost:5173,https://thetavlo.com,https://www.thetavlo.com,https://dev.thetavlo.com")
  .split(",").map((o) => o.trim()).filter(Boolean)); 
const __dirname = fileURLToPath(import.meta.url);

app.use(helmet());
app.use(cors({
  origin: (origin, cb) => cb(null, !origin || allowedOrigins.has(origin)), // rechazo limpio, sin lanzar Error (evita 500 en el preflight)
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
  maxAge: 86400,                                                          // cachea el preflight 24 h
}));
app.use(express.json());

// API REST "clásica" — reservada a superficie pública/legacy (ver sección C
// de la auditoría): webhooks, endpoints de terceros. El core de la app
// (incluyendo invitaciones) vive en tRPC, montado abajo.
app.use("/api/v1", apiRouter);

app.use(
  "/api/trpc",
  createExpressMiddleware({
    router: appRouter,
    createContext,
    onError: ({ error, path, type }) => {
      console.error(`ERROR: ${error} on ${path}, with type ${type}`);
    },
  }),
);

app.get("/robots.txt", (_req, res) => {
  res.type("text/plain");
  res.sendFile(path.join(__dirname, "robots.txt"));
});

app.get("/sitemap.xml", (_req, res) => {
  res.type("application/xml");
  res.sendFile(path.join(__dirname, "sitemap.xml"));
});

app.get("/privacidad", (_req, res) => {
  res.type("html");
  res.sendFile(path.join(__dirname, "legal/privacidad.html"));
});

app.get("/terminos", (_req, res) => {
  res.type("html");
  res.sendFile(path.join(__dirname, "legal/terminos.html"));
});

// SPA fallback (after API/static routes). GET/HEAD only to avoid masking API errors.
app.get(/^\/(?!api(?:\/|$)).*/, (_req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.use((_req, res) => {
  res.status(404).json({ error: "Not found" });
});

// export default serverless(app);

async function start() {
  try {
    await markdownService.init();
    markdownWatcher.start();
    console.log(`[markdown] Índice listo: ${markdownService.getStatus().documents} documento(s).`);
  } catch (error) {
    console.error("[markdown] No se pudo inicializar el índice markdown (se continúa sin bloquear):", error);
  }

  const server = app.listen(Number(PORT), HOST_NAME, () => {
    console.log(`Server is running on ${HOST_NAME}:${PORT}`);
  });

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[server] Cerrando por ${signal}...`);
    await markdownWatcher.close().catch((error) => {
      console.error("[markdown] Error cerrando watcher:", error);
    });
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on("SIGINT", () => { void shutdown("SIGINT"); });
  process.on("SIGTERM", () => { void shutdown("SIGTERM"); });
}

void start();
