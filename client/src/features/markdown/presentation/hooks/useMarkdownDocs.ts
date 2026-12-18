import { useEffect, useState } from "react";
import type { MarkdownDoc, MarkdownDocMeta } from "../../domain/markdown.entity";
import { markdownRepository } from "../../infrastructure/markdownRepository.trpc";

export function useMarkdownDocs(selectedSlug: string | null) {
  const [docs, setDocs] = useState<MarkdownDocMeta[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [doc, setDoc] = useState<MarkdownDoc | null>(null);
  const [docLoading, setDocLoading] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setListLoading(true);
    setListError(null);
    void markdownRepository
      .list()
      .then((items) => {
        if (cancelled) return;
        setDocs(items);
      })
      .catch((error) => {
        if (cancelled) return;
        setListError(error instanceof Error ? error.message : "No se pudo cargar la documentación.");
      })
      .finally(() => {
        if (!cancelled) setListLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedSlug) {
      setDoc(null);
      setDocError(null);
      setDocLoading(false);
      return;
    }
    let cancelled = false;
    setDocLoading(true);
    setDocError(null);
    void markdownRepository
      .getBySlug(selectedSlug)
      .then((item) => {
        if (cancelled) return;
        setDoc(item);
      })
      .catch((error) => {
        if (cancelled) return;
        setDoc(null);
        setDocError(error instanceof Error ? error.message : "No se pudo cargar el documento.");
      })
      .finally(() => {
        if (!cancelled) setDocLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedSlug]);

  return { docs, listLoading, listError, doc, docLoading, docError };
}
