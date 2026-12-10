import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useMarketplace } from "../presentation/hooks/useMarketplace";
import type { MarketplaceListing } from "../domain/marketplace.types";
import { InstallDialog } from "./InstallDialog";
import { PluginCard } from "./PluginCard";
import "./marketplace.css";

interface Props {
  heading?: string;
  /** Sin padding/ancho máximo propios (para usarlo dentro de un modal). */
  embedded?: boolean;
  /** Los plugins instalados se listan primero (orden estable dentro de cada grupo). */
  installedFirst?: boolean;
}

const isInstalled = (p: MarketplaceListing) => p.installedVersion !== null;

/** Catálogo único: lo usan `/marketplace/plugins` y el modal del menú de usuario. */
export function MarketplaceCatalog({ heading, embedded = false, installedFirst = false }: Props) {
  const mkt = useMarketplace();
  const [pending, setPending] = useState<MarketplaceListing | null>(null);

  const items = useMemo(
    () =>
      installedFirst
        ? [...mkt.items].sort((a, b) => Number(isInstalled(b)) - Number(isInstalled(a)))
        : mkt.items,
    [mkt.items, installedFirst],
  );

  return (
    <section className={embedded ? "mkt mkt--embedded" : "mkt"} aria-label="Marketplace de plugins">
      {heading && <h1>{heading}</h1>}
      <label className="mkt-search">
        <span>Buscar plugins</span>
        <input type="search" value={mkt.query} onChange={(e) => mkt.setQuery(e.target.value)} placeholder="Nombre o descripción" />
      </label>

      {mkt.actionError && <p role="alert" className="mkt-error">{mkt.actionError}</p>}
      <p aria-live="polite" className="mkt-status">
        {mkt.status === "loading" && "Cargando…"}
        {mkt.status === "error" && "No se pudo cargar el catálogo. Inténtalo de nuevo más tarde."}
        {mkt.status === "ready" && items.length === 0 && "No hay plugins que coincidan con tu búsqueda."}
      </p>

      <div className="mkt-grid">
        {items.map((p) => (
          <PluginCard
            key={p.id}
            plugin={p}
            busy={mkt.busyId === p.id}
            onInstall={setPending}
            onUninstall={(x) => void mkt.uninstall(x.id)}
          />
        ))}
      </div>

      {/* Portal a body: un ancestro con transform (modal) rompería el `position: fixed` del diálogo. */}
      {pending &&
        createPortal(
          <div className="mkt mkt--embedded">
            <InstallDialog
              plugin={pending}
              onCancel={() => setPending(null)}
              onConfirm={() => {
                const plugin = pending;
                setPending(null);
                void mkt.install(plugin.id, plugin.permissions);
              }}
            />
          </div>,
          document.body,
        )}
    </section>
  );
}