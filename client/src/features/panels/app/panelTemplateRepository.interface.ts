import type { AppErr, ResultApp } from "#core/appCore/domain/AppCore.type";
import type {
  ConvertPanelToTemplateDTO,
  CreatePanelFromTemplateDTO,
  CreatePanelFromTemplateResult,
  PanelTemplate,
} from "../domain/panelTemplate.entity";

export interface PanelTemplateRepository {
  /** `listTemplates`: plantillas del usuario, ordenadas por categoría y nombre. */
  listTemplates(): Promise<ResultApp<PanelTemplate[], AppErr>>;
  /** `createPanelFromTemplate`: crea un panel nuevo con widgets clonados (ids nuevos). */
  createPanelFromTemplate(
    data: CreatePanelFromTemplateDTO,
  ): Promise<ResultApp<CreatePanelFromTemplateResult, AppErr>>;
  /** `convertPanelToTemplate`: guarda un panel existente como plantilla. */
  convertPanelToTemplate(
    data: ConvertPanelToTemplateDTO,
  ): Promise<ResultApp<PanelTemplate, AppErr>>;
}
