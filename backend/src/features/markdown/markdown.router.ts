import { TRPCError } from "@trpc/server";
import { protectedProcedure, publicProcedure, router } from "../../trpc/trpc.js";
import { asObject, asString } from "../../trpc/validate.js";
import type { MarkdownContentService } from "./markdown.service.js";
import { markdownService } from "./markdown.instance.js";

function parseSlugInput(raw: unknown): { slug: string } {
  const value = asObject(raw);
  const slug = asString(value.slug, "slug").trim().toLowerCase();
  if (!slug) throw new TRPCError({ code: "BAD_REQUEST", message: '"slug" es requerido.' });
  if (slug.includes("..") || slug.includes("\\") || slug.startsWith("/")) {
    throw new TRPCError({ code: "BAD_REQUEST", message: '"slug" no es válido.' });
  }
  return { slug };
}

function assertCanResync(ctx: { user: { uid: string; isDev: boolean } }): void {
  const adminUids = new Set(
    (process.env.PLUGIN_ADMIN_UIDS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );
  if (ctx.user.isDev || adminUids.has(ctx.user.uid)) return;
  throw new TRPCError({ code: "FORBIDDEN", message: "No tienes permisos para resincronizar la documentación." });
}

export function createMarkdownRouter(service: MarkdownContentService) {
  return router({
    status: publicProcedure.query(() => {
      const status = service.getStatus();
      // Do not expose absolute outputDir path; expose only whether enabled.
      return {
        ready: status.ready,
        watching: status.watching,
        sourceDirs: status.sourceDirs,
        outputMirrorEnabled: Boolean(status.outputDir),
        documents: status.documents,
        lastScanAt: status.lastScanAt,
        lastError: status.lastError,
      };
    }),

    list: publicProcedure.query(() => {
      return service.list();
    }),

    bySlug: publicProcedure.input(parseSlugInput).query(({ input }) => {
      const doc = service.getBySlug(input.slug);
      if (!doc) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Documento markdown no encontrado." });
      }
      return doc;
    }),

    resync: protectedProcedure.mutation(async ({ ctx }) => {
      assertCanResync(ctx);
      const status = await service.resync();
      return {
        ready: status.ready,
        watching: status.watching,
        documents: status.documents,
        lastScanAt: status.lastScanAt,
        lastError: status.lastError,
      };
    }),
  });
}

export const markdownRouter = createMarkdownRouter(markdownService);
