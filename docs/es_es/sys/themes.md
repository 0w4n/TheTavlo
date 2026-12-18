[English](../../en_uk/sys/themes.md) | [Español](../../es_es/sys/themes.md)

# Sistema (temas)

## Alcance
Este documento describe el **sistema de temas real** implementado en TheTavlo. Los temas no son un sistema de plugins; se construyen con ficheros CSS de tokens estilo MD3 y una capa de bootstrap/contexto React.

## Arquitectura

### Componentes principales
- **Tokens/hojas de estilo**: `client/src/styles/light.css`, `dark.css`, `light-mc.css`, `dark-mc.css`, `light-hc.css`, `dark-hc.css`, `tokens-bridge.css` (importados en `main.tsx`).
- **Bootstrap (mitigación de FOUC)**: `client/src/shared/themes/themeBootstrap.ts`.
- **Estado/persistencia de tema**: `client/src/shared/themes/presentation/context/themeContext.tsx` + `FirebaseThemeRepository`.
- **Reglas/tipos de dominio**: `client/src/shared/themes/domain/*`.
- **Controles de UI**: `ThemeToggleButton` y `ThemeSettingsDialog` (`client/src/components/*`).

## Bootstrap y aplicación en runtime

### `themeBootstrap.ts`
Responsabilidades:
- Define el modelo de preferencias (`mode`: `light|dark|system`, `contrast`: `standard|medium|high`).
- Guarda preferencias en `localStorage` con clave `thetavlo.theme`.
- Resuelve la clase efectiva (`light`, `dark`, `light-medium-contrast`, etc.).
- Aplica la clase en `document.documentElement`, ajusta `color-scheme` y mantiene `.dark` por compatibilidad legacy.
- `bootstrapTheme()` lee la preferencia guardada y la aplica antes del render de React.

### `ThemeProvider` (`themeContext.tsx`)
Responsabilidades:
- Carga/guarda configuración de tema vía `FirebaseThemeRepository` (con ámbito de usuario autenticado).
- Aplica configuración por defecto si no hay guardada (`mode: system`, `contrast: standard`, `preset: default`, `fontSize: medium`, `borderRadius: rounded`, `animations: true`).
- Sincroniza modo/contraste con localStorage y aplica la clase al cambiar.
- Escucha cambios de `prefers-color-scheme` cuando el modo es `system`.
- Expone acciones: `setMode`, `setContrast`, `setPreset`, `setCustomColor`, `setFontSize`, `setBorderRadius`, `toggleAnimations`, `resetTheme`.

## Modelo de estilos

### Fuente de verdad
- Los CSS de tokens MD3 + `tokens-bridge.css` son la base para colores/tokens por defecto.
- El `ThemeProvider` inyecta variables legacy `--color-*` solo en escenarios de preset/custom override.
- Los tokens no de color se aplican como variables CSS:
  - `--font-scale`
  - `--border-radius`
  - `--transition-speed` (`200ms` o `0ms` según animaciones)

### Modos de personalización
- **Modo**: light/dark/system.
- **Contraste**: standard/medium/high.
- **Preset/colores personalizados**: selección de preset; colores custom validados por `ThemeRules.validateColor`.
- **Tipografía/forma**: tamaño de fuente y radio de borde.
- **Movimiento**: toggle de animaciones.

## Persistencia y ámbito
- **Local (arranque temprano)**: `localStorage` (`thetavlo.theme`) para aplicar clase inicial sin parpadeo.
- **Remoto/config de usuario**: configuración Firebase mediante `FirebaseThemeRepository` cuando hay autenticación.
- `AuthenticatedThemeBoundary` en `App.tsx` monta `ThemeProvider` solo tras resolver auth/autenticación (antes de auth se usan los valores bootstrap).

## Guía de extensión/personalización (alineada con código actual)
- Añadir o ajustar tokens en `client/src/styles/*` y mantener alineado `tokens-bridge.css`.
- Extender opciones de tema actualizando tipos/reglas de dominio (`shared/themes/domain`) y acciones de `ThemeProvider`.
- Mantener `themeBootstrap` sincronizado con cualquier nueva clase de tema.
- Preservar el bootstrap en localStorage para evitar flash de tema al cargar.
- Si se añaden campos persistidos, actualizar mapeo del repositorio y configuración por defecto con compatibilidad hacia atrás.

## Limitaciones observadas
- No hay un cargador de “temas como plugins”; los temas son assets en tiempo de compilación + preferencias/config en runtime.
- La persistencia de configuración depende del contexto autenticado; landing/páginas no autenticadas usan bootstrap local por defecto.