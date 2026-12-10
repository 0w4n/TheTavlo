import type { TavloPlugin, TavloPluginConstructor } from "./../domain/plugin.modal";
import { createPluginContext, type CreatePluginContextOptions, type PluginContextHandle } from "./createPluginContext";

export interface MountedPlugin {
  plugin: TavloPlugin;
  handle: PluginContextHandle;
  unmount: () => Promise<void>;
}

/**
 * Mount a class-based plugin (default export of `main.ts`) against a panel.
 *
 * The host is responsible for calling `unmount()` when the panel/scope is torn
 * down. Unmount is idempotent.
 */
export async function mountPlugin(
  PluginCtor: TavloPluginConstructor,
  options: CreatePluginContextOptions,
): Promise<MountedPlugin> {
  const handle = createPluginContext(options);
  const plugin = new PluginCtor(handle.context);

  let unmounted = false;
  const unmount = async () => {
    if (unmounted) return;
    unmounted = true;
    try {
      await plugin.onUnmount();
    } finally {
      await handle.dispose();
    }
  };

  try {
    await plugin.onMount();
  } catch (error) {
    // Ensure partial mounts do not leak listeners/services.
    await unmount().catch(() => undefined);
    throw error;
  }

  return { plugin, handle, unmount };
}
