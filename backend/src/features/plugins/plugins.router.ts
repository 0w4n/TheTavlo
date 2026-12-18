import { router } from "../../trpc/trpc.js";
import { devPluginsRouter } from "./dev/dev.router.js";
import { marketplaceRouter } from "./marketplace/marketplace.router.js";
import { runtimeRouter } from "./runtime/runtime.router.js";

/** Se monta en root.router.ts como `plugins: pluginsRouter`
 *  → plugins.marketplace.*, plugins.runtime.*, plugins.dev.* */
export const pluginsRouter = router({
  marketplace: marketplaceRouter,
  runtime: runtimeRouter,
  dev: devPluginsRouter,
});
