import { useState } from "react";
import { useDevPlugins } from "../dev/useDevPlugins";
import "./devPlugins.css";

const MANIFEST_PLACEHOLDER = `{
  "manifestVersion": 1,
  "hostApi": 1,
  "id": "acme.my-plugin",
  "name": "My Plugin",
  "version": "0.0.1",
  "description": "Local dev plugin",
  "author": { "name": "Me" },
  "license": "MIT",
  "permissions": [],
  "widgets": [
    { "key": "main", "name": "Main", "description": "" }
  ]
}`;

export function DevPluginsPanel() {
  const dev = useDevPlugins();
  const [sourceUrl, setSourceUrl] = useState("http://localhost:5173/index.html");
  const [manifest, setManifest] = useState(MANIFEST_PLACEHOLDER);
  const [open, setOpen] = useState(true);

  return (
    <section className="dev-plugins" aria-label="Plugins de desarrollo local">
      <div className="dev-plugins__header">
        <div>
          <h2>Plugins de desarrollo</h2>
          <p className="dev-plugins__hint">
            Solo visible para usuarios <code>isDev</code>. Los bundles se cargan desde localhost en un iframe sandboxed.
          </p>
        </div>
        <button type="button" className="dev-plugins__btn" onClick={() => setOpen((v) => !v)}>
          {open ? "Ocultar" : "Mostrar"}
        </button>
      </div>

      {open && (
        <>
          {dev.error && <p role="alert" className="mkt-error">{dev.error}</p>}

          <form
            className="dev-plugins__form"
            onSubmit={(e) => {
              e.preventDefault();
              void dev.register(manifest, sourceUrl);
            }}
          >
            <label className="dev-plugins__field">
              <span>URL local del bundle (index.html)</span>
              <input
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="http://localhost:5173/index.html"
                spellCheck={false}
              />
            </label>
            <label className="dev-plugins__field">
              <span>Manifest (JSON)</span>
              <textarea
                value={manifest}
                onChange={(e) => setManifest(e.target.value)}
                rows={12}
                spellCheck={false}
              />
            </label>
            <div className="dev-plugins__actions">
              <button type="submit" className="dev-plugins__btn dev-plugins__btn--primary" disabled={dev.busyId === "__register__"}>
                {dev.busyId === "__register__" ? "Registrando…" : "Registrar / actualizar"}
              </button>
              <button type="button" className="dev-plugins__btn" onClick={() => void dev.reload()} disabled={dev.busyId !== null}>
                Recargar
              </button>
            </div>
          </form>

          <div className="dev-plugins__list" aria-live="polite">
            {dev.status === "loading" && <p className="mkt-status">Cargando plugins de desarrollo…</p>}
            {dev.status === "ready" && dev.items.length === 0 && <p className="mkt-status">No hay plugins locales registrados.</p>}
            {dev.items.map((p) => {
              const runtime = dev.runtimePlugins.get(p.pluginId);
              return (
                <article key={p.pluginId} className="dev-plugins__card">
                  <div className="dev-plugins__card-head">
                    <div>
                      <strong>{p.manifest.name}</strong> <span className="dev-plugins__meta">{p.pluginId} · v{p.manifest.version}</span>
                    </div>
                    <span className={`dev-plugins__badge dev-plugins__badge--${p.status}`}>{p.status}</span>
                  </div>
                  <p className="dev-plugins__meta">URL: <code>{p.source.url}</code></p>
                  <p className="dev-plugins__meta">Permisos: {p.manifest.permissions.length ? p.manifest.permissions.join(", ") : "(ninguno)"}</p>
                  <p className="dev-plugins__meta">Widgets: {p.manifest.widgets.map((w) => w.key).join(", ") || "(ninguno)"}</p>
                  <p className="dev-plugins__meta">Runtime: {runtime ? (runtime.source === "local-dev" ? "resuelto (local-dev)" : "resuelto") : "no resuelto en panel actual"}</p>
                  {p.lastError && <p className="mkt-error">Error: {p.lastError}</p>}
                  <p className="dev-plugins__meta">Actualizado: {new Date(p.updatedAt).toLocaleString()}</p>
                  <div className="dev-plugins__actions">
                    <button type="button" className="dev-plugins__btn" disabled={dev.busyId === p.pluginId} onClick={() => void dev.setEnabled(p.pluginId, !p.enabled)}>
                      {p.enabled ? "Deshabilitar" : "Habilitar"}
                    </button>
                    <button type="button" className="dev-plugins__btn" disabled={dev.busyId === p.pluginId} onClick={() => void dev.refreshStatus(p.pluginId)}>
                      Validar
                    </button>
                    <button type="button" className="dev-plugins__btn" disabled={dev.busyId === p.pluginId} onClick={() => void dev.reload()}>
                      Recargar runtime
                    </button>
                    <button type="button" className="dev-plugins__btn dev-plugins__btn--danger" disabled={dev.busyId === p.pluginId} onClick={() => void dev.remove(p.pluginId)}>
                      Eliminar
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
