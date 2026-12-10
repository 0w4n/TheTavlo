import {
  err,
  validationErr,
  type AppErr,
  type ResultApp,
} from "#core/appCore/domain/AppCore.type";
import {
  validateTemplateCategory,
  validateTemplateDescription,
  validateTemplateName,
  type ConvertPanelToTemplateDTO,
  type CreatePanelFromTemplateDTO,
  type CreatePanelFromTemplateResult,
  type PanelTemplate,
} from "../domain/panelTemplate.entity";
import type { PanelTemplateRepository } from "./panelTemplateRepository.interface";

export class PanelTemplatesService {
  constructor(private repository: PanelTemplateRepository) {}

  listTemplates(): Promise<ResultApp<PanelTemplate[], AppErr>> {
    return this.repository.listTemplates();
  }

  async createPanelFromTemplate(
    data: CreatePanelFromTemplateDTO,
  ): Promise<ResultApp<CreatePanelFromTemplateResult, AppErr>> {
    if (!data.templateId) {
      return err(validationErr("Elige una plantilla", { templateId: "Elige una plantilla" }));
    }
    if (data.name !== undefined) {
      const nameError = validateTemplateName(data.name);
      if (nameError) return err(validationErr(nameError, { name: nameError }));
    }
    return this.repository.createPanelFromTemplate({
      ...data,
      name: data.name?.trim(),
    });
  }

  async convertPanelToTemplate(
    data: ConvertPanelToTemplateDTO,
  ): Promise<ResultApp<PanelTemplate, AppErr>> {
    const errors: Record<string, string> = {};
    const nameError = validateTemplateName(data.name);
    if (nameError) errors.name = nameError;
    const categoryError = validateTemplateCategory(data.category);
    if (categoryError) errors.category = categoryError;
    const descriptionError = validateTemplateDescription(data.description);
    if (descriptionError) errors.description = descriptionError;

    const firstError = Object.values(errors)[0];
    if (firstError) return err(validationErr(firstError, errors));

    return this.repository.convertPanelToTemplate({
      ...data,
      name: data.name.trim(),
      category: data.category.trim(),
      description: data.description.trim(),
    });
  }
}
