import { useCallback, useState } from "react";
import { PanelTemplatesService } from "../../app/panelTemplates.service";
import { TrpcPanelTemplateRepository } from "../../infrastructure/panelTemplateRepository.trpc";
import type {
  ConvertPanelToTemplateDTO,
  CreatePanelFromTemplateDTO,
  CreatePanelFromTemplateResult,
  PanelTemplate,
} from "../../domain/panelTemplate.entity";

// Las plantillas viven solo en el backend (no hay suscripción en tiempo real),
// así que un servicio único a nivel de módulo es suficiente — sin Provider.
const service = new PanelTemplatesService(new TrpcPanelTemplateRepository());

export type PanelTemplatesStatus = "idle" | "loading" | "ready" | "error";

export type TemplateActionResult<T> =
  | { ok: true; value: T }
  | { ok: false; message: string };

export default function usePanelTemplates() {
  const [templates, setTemplates] = useState<PanelTemplate[]>([]);
  const [status, setStatus] = useState<PanelTemplatesStatus>("idle");
  const [error, setError] = useState<string | null>(null);

  const loadTemplates = useCallback(async () => {
    setStatus("loading");
    setError(null);
    const result = await service.listTemplates();
    if (result.success) {
      setTemplates(result.value);
      setStatus("ready");
    } else {
      setError(result.err.message);
      setStatus("error");
    }
  }, []);

  const createPanelFromTemplate = useCallback(
    async (
      data: CreatePanelFromTemplateDTO,
    ): Promise<TemplateActionResult<CreatePanelFromTemplateResult>> => {
      const result = await service.createPanelFromTemplate(data);
      return result.success
        ? { ok: true, value: result.value }
        : { ok: false, message: result.err.message };
    },
    [],
  );

  const convertPanelToTemplate = useCallback(
    async (
      data: ConvertPanelToTemplateDTO,
    ): Promise<TemplateActionResult<PanelTemplate>> => {
      const result = await service.convertPanelToTemplate(data);
      if (!result.success) return { ok: false, message: result.err.message };
      setTemplates((current) => [...current, result.value]);
      return { ok: true, value: result.value };
    },
    [],
  );

  return {
    templates,
    status,
    error,
    loadTemplates,
    createPanelFromTemplate,
    convertPanelToTemplate,
  };
}
