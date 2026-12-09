export type ThemeModePref = "light" | "dark" | "system";
export type ThemeContrastPref = "standard" | "medium" | "high";

export type ThemePreference = {
  mode: ThemeModePref;
  contrast: ThemeContrastPref;
};

const STORAGE_KEY = "thetavlo.theme";

export const DEFAULT_THEME_PREFERENCE: ThemePreference = {
  mode: "system",
  contrast: "standard",
};

const THEME_CLASSES = [
  "light",
  "dark",
  "light-medium-contrast",
  "dark-medium-contrast",
  "light-high-contrast",
  "dark-high-contrast",
] as const;

export type ThemeClassName = (typeof THEME_CLASSES)[number];

export function readStoredThemePreference(): ThemePreference {
  if (typeof window === "undefined") return DEFAULT_THEME_PREFERENCE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_THEME_PREFERENCE;
    const parsed = JSON.parse(raw) as Partial<ThemePreference>;
    const mode =
      parsed.mode === "light" || parsed.mode === "dark" || parsed.mode === "system"
        ? parsed.mode
        : DEFAULT_THEME_PREFERENCE.mode;
    const contrast =
      parsed.contrast === "medium" || parsed.contrast === "high" || parsed.contrast === "standard"
        ? parsed.contrast
        : DEFAULT_THEME_PREFERENCE.contrast;
    return { mode, contrast };
  } catch {
    return DEFAULT_THEME_PREFERENCE;
  }
}

export function storeThemePreference(pref: ThemePreference): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(pref));
}

export function getSystemThemeMode(): "light" | "dark" {
  if (typeof window === "undefined") return "dark";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function resolveThemeClassName(pref: ThemePreference): ThemeClassName {
  const mode = pref.mode === "system" ? getSystemThemeMode() : pref.mode;
  if (pref.contrast === "medium") {
    return mode === "dark" ? "dark-medium-contrast" : "light-medium-contrast";
  }
  if (pref.contrast === "high") {
    return mode === "dark" ? "dark-high-contrast" : "light-high-contrast";
  }
  return mode;
}

export function applyThemePreference(pref: ThemePreference): ThemeClassName {
  const className = resolveThemeClassName(pref);
  if (typeof document === "undefined") return className;
  const root = document.documentElement;
  root.classList.remove(...THEME_CLASSES, "dark");
  root.classList.add(className);
  // Legacy compatibility: some code/selectors may still target `.dark`.
  if (className.startsWith("dark")) root.classList.add("dark");
  root.style.colorScheme = className.startsWith("dark") ? "dark" : "light";
  return className;
}

export function bootstrapTheme(): ThemePreference {
  const pref = readStoredThemePreference();
  applyThemePreference(pref);
  return pref;
}
