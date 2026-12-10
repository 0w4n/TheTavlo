import { ThemeRules } from "#shared/themes/domain/theme.rules";
import type { FirebaseThemeRepository } from "../../infrastructure/themeRepository.firebase.ts";
import type {
  ThemeColors,
  ThemeConfig,
  ThemeContrast,
  ThemeMode,
  ThemePreset,
} from "../../domain/theme.entity.js";
import {
  createContext,
  useState,
  useEffect,
  type PropsWithChildren,
  useMemo,
} from "react";
import { Timestamp } from "firebase/firestore";
import {
  applyThemePreference,
  storeThemePreference,
} from "#shared/themes/themeBootstrap";

type ThemeContextValue = {
  config: ThemeConfig;
  colors: ThemeColors;
  isDark: boolean;
  setMode: (mode: ThemeMode) => Promise<void>;
  setContrast: (contrast: ThemeContrast) => Promise<void>;
  setPreset: (preset: ThemePreset) => Promise<void>;
  setCustomColor: (key: keyof ThemeColors, value: string) => Promise<void>;
  setFontSize: (size: ThemeConfig["fontSize"]) => Promise<void>;
  setBorderRadius: (radius: ThemeConfig["borderRadius"]) => Promise<void>;
  toggleAnimations: () => Promise<void>;
  resetTheme: () => Promise<void>;
};

export const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

const DEFAULT_THEME_CONFIG: Omit<ThemeConfig, "id"> = {
  mode: "system",
  contrast: "standard",
  preset: "default",
  fontSize: "medium",
  borderRadius: "rounded",
  animations: true,
  createdAt: Timestamp.now(),
  updatedAt: Timestamp.now(),
};

// const THEME_CLASSES = [
//   "light",
//   "dark",
//   "light-medium-contrast",
//   "dark-medium-contrast",
//   "light-high-contrast",
//   "dark-high-contrast",
// ] as const;

function applyThemeClass(mode: ThemeMode, contrast: ThemeContrast) {
  const className = applyThemePreference({ mode, contrast });
  // Keep legacy .dark selector support used by existing code.
  const root = document.documentElement;
  if (className.startsWith("dark")) root.classList.add("dark");
  else root.classList.remove("dark");
  return className;
}

function clearCustomColorVars(root: HTMLElement) {
  // Remove only inline vars we manage (legacy --color-* custom palette).
  const toRemove: string[] = [];
  for (let i = 0; i < root.style.length; i++) {
    const name = root.style[i];
    if (name.startsWith("--color-")) toRemove.push(name);
  }
  toRemove.forEach((name) => root.style.removeProperty(name));
}

export function ThemeProvider({
  children,
  themeRepository,
}: PropsWithChildren<{
  themeRepository: FirebaseThemeRepository;
}>) {
  const [config, setConfig] = useState<ThemeConfig>({
    ...DEFAULT_THEME_CONFIG,
    id: "temp",
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  });

  const [_loading, setLoading] = useState(true);

  useEffect(() => {
    const loadTheme = async () => {
      try {
        const saved = await themeRepository.getThemeConfig();
        if (saved) {
          setConfig({
            ...DEFAULT_THEME_CONFIG,
            ...saved,
            contrast: saved.contrast ?? "standard",
          });
        } else {
          const newConfig = await themeRepository.saveThemeConfig(DEFAULT_THEME_CONFIG);
          setConfig({ ...DEFAULT_THEME_CONFIG, ...newConfig });
        }
      } catch (error) {
        console.error("Error loading theme:", error);
      } finally {
        setLoading(false);
      }
    };

    void loadTheme();
  }, [themeRepository]);

  // Apply theme class early/every change. Also sync localStorage for FOUC-free bootstrap.
  useEffect(() => {
    storeThemePreference({ mode: config.mode, contrast: config.contrast ?? "standard" });
    applyThemeClass(config.mode, config.contrast ?? "standard");
  }, [config.mode, config.contrast]);

  // Escuchar cambios de sistema (para modo auto)
  useEffect(() => {
    if (config.mode !== "system") return;

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = () => {
      applyThemeClass("system", config.contrast ?? "standard");
      // Force rerender so computed isDark/colors reflect system change.
      setConfig((prev) => ({ ...prev, updatedAt: Timestamp.now() }));
    };

    mediaQuery.addEventListener("change", handler);
    return () => mediaQuery.removeEventListener("change", handler);
  }, [config.mode, config.contrast]);

  const colors = useMemo(() => ThemeRules.getColors(config), [config]);
  const isDark = useMemo(
    () => ThemeRules.getEffectiveMode(config.mode) === "dark",
    [config.mode]
  );

  const setMode = async (mode: ThemeMode) => {
    const updated = await themeRepository.updateThemeConfig({ mode });
    setConfig((prev) => ({ ...prev, ...updated, mode }));
  };

  const setContrast = async (contrast: ThemeContrast) => {
    const updated = await themeRepository.updateThemeConfig({ contrast });
    setConfig((prev) => ({ ...prev, ...updated, contrast }));
  };

  const setPreset = async (preset: ThemePreset) => {
    const updated = await themeRepository.updateThemeConfig({
      preset,
      customColors: preset === "custom" ? config.customColors : null,
    });
    setConfig((prev) => ({ ...prev, ...updated, preset, customColors: preset === "custom" ? (prev.customColors ?? null) : null }));
  };

  const setCustomColor = async (key: keyof ThemeColors, value: string) => {
    if (!ThemeRules.validateColor(value)) {
      throw new Error("Color inválido");
    }

    const updated = await themeRepository.updateThemeConfig({
      preset: "custom",
      customColors: {
        ...config.customColors,
        [key]: value,
      },
    });
    setConfig((prev) => ({
      ...prev,
      ...updated,
      preset: "custom",
      customColors: { ...(prev.customColors ?? {}), [key]: value },
    }));
  };

  const setFontSize = async (fontSize: ThemeConfig["fontSize"]) => {
    const updated = await themeRepository.updateThemeConfig({ fontSize });
    setConfig((prev) => ({ ...prev, ...updated, fontSize }));
  };

  const setBorderRadius = async (borderRadius: ThemeConfig["borderRadius"]) => {
    const updated = await themeRepository.updateThemeConfig({ borderRadius });
    setConfig((prev) => ({ ...prev, ...updated, borderRadius }));
  };

  const toggleAnimations = async () => {
    const updated = await themeRepository.updateThemeConfig({
      animations: !config.animations,
    });
    setConfig((prev) => ({ ...prev, ...updated, animations: !prev.animations }));
  };

  const resetTheme = async () => {
    const updated = await themeRepository.saveThemeConfig(DEFAULT_THEME_CONFIG);
    setConfig({ ...DEFAULT_THEME_CONFIG, ...updated });
  };

  // Apply CSS variables for presets/custom overrides + non-color tokens.
  useEffect(() => {
    const root = document.documentElement;

    // MD3 files + tokens-bridge are the source of truth for default colors.
    // Only inject legacy --color-* vars when using a preset/custom override.
    clearCustomColorVars(root);
    const hasCustomOverrides = config.preset === "custom" && !!config.customColors;
    const usePresetOverrides = config.preset !== "default" && config.preset !== "custom";
    if (hasCustomOverrides || usePresetOverrides) {
      Object.entries(colors).forEach(([key, value]) => {
        root.style.setProperty(`--color-${key}`, value);
      });
    }

    // Aplicar font size
    const scale = ThemeRules.getFontSizeScale(config.fontSize);
    root.style.setProperty("--font-scale", scale.toString());

    // Aplicar border radius
    const radius = ThemeRules.getBorderRadiusValue(config.borderRadius);
    root.style.setProperty("--border-radius", radius);

    // Aplicar animaciones
    root.style.setProperty(
      "--transition-speed",
      config.animations ? "200ms" : "0ms"
    );
  }, [colors, config]);

  // Do not block rendering while loading theme; bootstrap + bridge already applied defaults.

  const value: ThemeContextValue = {
    config,
    colors,
    isDark,
    setMode,
    setContrast,
    setPreset,
    setCustomColor,
    setFontSize,
    setBorderRadius,
    toggleAnimations,
    resetTheme,
  };

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}
