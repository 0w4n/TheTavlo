import {
  trpcMutation,
  trpcQuery,
} from "#core/appCore/infrastructure/api/trpcClient";
import {
  err,
  ok,
  unexpectedErr,
  type AppErr,
  type ResultApp,
} from "#core/appCore/domain/AppCore.type";
import type { PanelTemplateRepository } from "../app/panelTemplateRepository.interface";
import {
  parseCreatePanelFromTemplateResult,
  parsePanelTemplate,
  parsePanelTemplates,
  type ConvertPanelToTemplateDTO,
  type CreatePanelFromTemplateDTO,
  type CreatePanelFromTemplateResult,
  type PanelTemplate,
} from "../domain/panelTemplate.entity";
import { toAppError } from "./panelRepository.trpc";

/** Errores de forma de la respuesta (parse*) se tratan como inesperados. */
function toTemplateError(error: unknown): AppErr {
  if (error instanceof Error && error.name !== "TRPCRequestError") {
    return unexpectedErr(error.message, error.stack);
  }
  return toAppError(error);
}

export class TrpcPanelTemplateRepository implements PanelTemplateRepository {
  async listTemplates(): Promise<ResultApp<PanelTemplate[], AppErr>> {
    try {
      const raw = await trpcQuery<unknown>("panels.listTemplates", {});
      return ok(parsePanelTemplates(raw));
    } catch (error) {
      return err(toTemplateError(error));
    }
  }

  async createPanelFromTemplate(
    data: CreatePanelFromTemplateDTO,
  ): Promise<ResultApp<CreatePanelFromTemplateResult, AppErr>> {
    try {
      const raw = await trpcMutation<unknown>("panels.createPanelFromTemplate", data);
      return ok(parseCreatePanelFromTemplateResult(raw));
    } catch (error) {
      return err(toTemplateError(error));
    }
  }

  async convertPanelToTemplate(
    data: ConvertPanelToTemplateDTO,
  ): Promise<ResultApp<PanelTemplate, AppErr>> {
    try {
      const raw = await trpcMutation<unknown>("panels.convertPanelToTemplate", data);
      return ok(parsePanelTemplate(raw));
    } catch (error) {
      return err(toTemplateError(error));
    }
  }
}
