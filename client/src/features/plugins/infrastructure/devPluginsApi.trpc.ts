import { trpcMutation, trpcQuery } from "#core/appCore/infrastructure/api/trpcClient";
import type { DevPluginRecord, PluginManifest } from "../domain/plugin.types";

export const devPluginsApi = {
  list: () => trpcQuery<DevPluginRecord[]>("plugins.dev.list", {}),
  register: (input: { manifest: PluginManifest | string; sourceUrl: string; enabled?: boolean }) =>
    trpcMutation<DevPluginRecord>("plugins.dev.register", input),
  remove: (pluginId: string) => trpcMutation<{ pluginId: string }>("plugins.dev.remove", { pluginId }),
  setEnabled: (pluginId: string, enabled: boolean) =>
    trpcMutation<DevPluginRecord>("plugins.dev.setEnabled", { pluginId, enabled }),
  refreshStatus: (pluginId: string) =>
    trpcMutation<DevPluginRecord>("plugins.dev.refreshStatus", { pluginId }),
};
