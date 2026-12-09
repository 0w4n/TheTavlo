import type { ThemeColors, ThemeConfig, ThemeContrast, ThemeMode } from "./theme.entity";
import { THEME_PRESETS } from "./theme.preset";
import { resolveThemeClassName, type ThemeClassName } from "../themeBootstrap";

export class ThemeRules {
  static getEffectiveMode(mode: ThemeMode): "light" | "dark" {
    if (mode === "system") {
      return window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
    }
    return mode;
  }

  static getThemeClassName(
    mode: ThemeMode,
    contrast: ThemeContrast = "standard",
  ): ThemeClassName {
    return resolveThemeClassName({ mode, contrast });
  }

  static getColors(config: ThemeConfig): ThemeColors {
    const effectiveMode = this.getEffectiveMode(config.mode);
    const preset = config.preset ?? "default";
    const presetColors = (THEME_PRESETS[preset] ?? THEME_PRESETS.default)[effectiveMode];

    // Si es custom y tiene customColors, mergear
    if (config.preset === "custom" && config.customColors) {
      return { ...presetColors, ...config.customColors };
    }

    return presetColors;
  }

  static validateColor(color: string): boolean {
    const hexRegex = /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/;
    return hexRegex.test(color);
  }

  static getFontSizeScale(size: ThemeConfig["fontSize"]): number {
    const scales = { small: 0.875, medium: 1, large: 1.125 };
    return scales[size];
  }

  static getBorderRadiusValue(radius: ThemeConfig["borderRadius"]): string {
    const values = { square: "0px", rounded: "8px", pill: "999px" };
    return values[radius];
  }
}
