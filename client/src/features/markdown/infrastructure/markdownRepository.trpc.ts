import { trpcPublicQuery } from "#core/appCore/infrastructure/api/trpcClient";
import type { MarkdownDoc, MarkdownDocMeta, MarkdownStatus } from "../domain/markdown.entity";

export const markdownRepository = {
  async getStatus(): Promise<MarkdownStatus> {
    return trpcPublicQuery<MarkdownStatus>("markdown.status", {});
  },

  async list(): Promise<MarkdownDocMeta[]> {
    return trpcPublicQuery<MarkdownDocMeta[]>("markdown.list", {});
  },

  async getBySlug(slug: string): Promise<MarkdownDoc> {
    return trpcPublicQuery<MarkdownDoc>("markdown.bySlug", { slug });
  },
};
