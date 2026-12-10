// API pública de la feature: el resto de la app SOLO importa desde aquí.
export { PluginRuntimeProvider } from "./presentation/context/PluginRuntimeProvider";
export { usePluginRuntime } from "./presentation/hooks/usePluginRuntime";
export { PanelPluginHost } from "./components/PanelPluginHost";
export { pluginWidgetType, parsePluginWidgetType } from "./domain/plugin.rules";
export { MarketplaceModal } from "./marketplace/components/MarketplaceModal";

// Plugin authoring/host contract helpers (class-based plugin model).
export { createPluginContext } from "./runtime/createPluginContext";
export type { CreatePluginContextOptions, PluginContextHandle } from "./runtime/createPluginContext";
export { mountPlugin } from "./runtime/mountPlugin";
export type { MountedPlugin } from "./runtime/mountPlugin";
