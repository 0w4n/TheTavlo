import { useCallback, useEffect, useState } from "react";
import { useOptionalPluginRuntime } from "../presentation/hooks/usePluginRuntime";
import { devPluginsApi } from "../infrastructure/devPluginsApi.trpc";
import type { DevPluginRecord } from "../domain/plugin.types";

type State = { status: "loading" | "ready" | "error"; items: DevPluginRecord[] };

export function useDevPlugins() {
  const runtime = useOptionalPluginRuntime();
  const refreshRuntime = runtime?.refresh;
  const plugins = runtime?.plugins ?? new Map();
  const [state, setState] = useState<State>({ status: "loading", items: [] });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setState((s) => ({ ...s, status: "loading" }));
    try {
      const items = await devPluginsApi.list();
      setState({ status: "ready", items });
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron cargar los plugins de desarrollo.");
      setState((s) => ({ ...s, status: "error" }));
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  const run = useCallback(async (id: string, action: () => Promise<unknown>) => {
    setBusyId(id);
    setError(null);
    try {
      await action();
      await reload();
      await refreshRuntime?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo completar la acción.");
    } finally {
      setBusyId(null);
    }
  }, [reload, refreshRuntime]);

  return {
    ...state,
    busyId,
    error,
    runtimePlugins: plugins,
    reload: () => run("__reload__", async () => {}),
    register: (manifest: string, sourceUrl: string) =>
      run("__register__", () => devPluginsApi.register({ manifest, sourceUrl, enabled: true })),
    remove: (pluginId: string) => run(pluginId, () => devPluginsApi.remove(pluginId)),
    setEnabled: (pluginId: string, enabled: boolean) => run(pluginId, () => devPluginsApi.setEnabled(pluginId, enabled)),
    refreshStatus: (pluginId: string) => run(pluginId, () => devPluginsApi.refreshStatus(pluginId)),
  };
}
