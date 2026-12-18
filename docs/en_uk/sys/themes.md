[English](../../en_uk/sys/themes.md) | [Español](../../es_es/sys/themes.md)

# System (themes)

## Scope
This document describes the **actual theming system** implemented in TheTavlo. Themes are not a plugin system; they are built from MD3-style CSS token files plus a React theme context/bootstrap layer.

## Architecture

### Main components
- **Token/stylesheets**: `client/src/styles/light.css`, `dark.css`, `light-mc.css`, `dark-mc.css`, `light-hc.css`, `dark-hc.css`, `tokens-bridge.css` (imported in `main.tsx`).
- **Bootstrap (FOUC mitigation)**: `client/src/shared/themes/themeBootstrap.ts`.
- **Theme state/persistence**: `client/src/shared/themes/presentation/context/themeContext.tsx` + `FirebaseThemeRepository`.
- **Domain rules/types**: `client/src/shared/themes/domain/*` (mode/contrast/preset/colors/font/radius/animation rules).
- **UI controls**: `ThemeToggleButton` and `ThemeSettingsDialog` (`client/src/components/*`).

## Bootstrap and runtime application

### `themeBootstrap.ts`
Responsibilities:
- Defines preference model (`mode`: `light|dark|system`, `contrast`: `standard|medium|high`).
- Stores preference in `localStorage` under key `thetavlo.theme`.
- Resolves effective theme class (`light`, `dark`, `light-medium-contrast`, etc.).
- Applies class to `document.documentElement`, sets `color-scheme`, and keeps legacy `.dark` class for compatibility.
- `bootstrapTheme()` reads stored preference and applies it before React render.

### `ThemeProvider` (`themeContext.tsx`)
Responsibilities:
- Loads/saves theme config via `FirebaseThemeRepository` (scoped to authenticated user).
- Defaults config when no saved config exists (`mode: system`, `contrast: standard`, `preset: default`, `fontSize: medium`, `borderRadius: rounded`, `animations: true`).
- Syncs mode/contrast to local storage and applies theme class on changes.
- Listens to `prefers-color-scheme` changes when mode is `system`.
- Exposes operations: `setMode`, `setContrast`, `setPreset`, `setCustomColor`, `setFontSize`, `setBorderRadius`, `toggleAnimations`, `resetTheme`.

## Styling model

### Source of truth
- MD3 token CSS files + `tokens-bridge.css` are the base source of truth for default colours/tokens.
- The ThemeProvider applies legacy `--color-*` CSS variables only for preset/custom override scenarios.
- Non-colour tokens are applied as CSS variables:
  - `--font-scale`
  - `--border-radius`
  - `--transition-speed` (`200ms` or `0ms` depending on animations)

### Customisation modes
- **Mode**: light/dark/system.
- **Contrast**: standard/medium/high.
- **Preset/custom colours**: preset selection; custom colour updates validated by `ThemeRules.validateColor`.
- **Typography/layout feel**: font size and border radius.
- **Motion**: animations toggle.

## Persistence and scope
- **Local (early boot)**: `localStorage` (`thetavlo.theme`) for FOUC-free initial class application.
- **Remote/user config**: Firebase-backed theme configuration via `FirebaseThemeRepository` when authenticated.
- `AuthenticatedThemeBoundary` in `App.tsx` mounts `ThemeProvider` only after auth is resolved/authenticated (pre-auth rendering still uses bootstrap defaults).

## Extension/customisation guidance (grounded in current code)
- Add or adjust design tokens in `client/src/styles/*` and keep `tokens-bridge.css` aligned.
- Extend theme options by updating domain types/rules (`shared/themes/domain`) and `ThemeProvider` actions.
- Keep `themeBootstrap` class resolution in sync with any new theme class names.
- Preserve localStorage bootstrap behaviour to avoid theme flash on load.
- If adding new persisted fields, update repository mapping and default config carefully for backward compatibility.

## Observed limitations
- The repository contains no separate “theme plugin” loader; themes are compile-time assets + runtime preference/config.
- Theme config persistence depends on authenticated user context; unauthenticated/landing pages rely on local bootstrap defaults.