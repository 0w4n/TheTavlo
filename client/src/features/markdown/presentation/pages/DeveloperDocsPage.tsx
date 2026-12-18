import { useEffect, useMemo, useState } from "react";
import { MarkdownHtml } from "../components/MarkdownHtml";
import { useMarkdownDocs } from "../hooks/useMarkdownDocs";
import "./developerDocs.css";

function getSlugFromPath(pathname: string): string | null {
  const prefix = "/developer";
  if (!pathname.startsWith(prefix)) return null;
  const rest = pathname.slice(prefix.length).replace(/^\/+/, "").replace(/\/+$/, "");
  if (!rest) return null;
  try {
    return decodeURIComponent(rest).toLowerCase();
  } catch {
    return rest.toLowerCase();
  }
}

function toDeveloperPath(slug: string): string {
  const safe = slug.split("/").map((p) => encodeURIComponent(p)).join("/");
  return `/developer/${safe}`;
}

export default function DeveloperDocsPage() {
  const [slug, setSlug] = useState<string | null>(() => getSlugFromPath(window.location.pathname));
  const { docs, listLoading, listError, doc, docLoading, docError } = useMarkdownDocs(slug);

  useEffect(() => {
    const onPop = () => setSlug(getSlugFromPath(window.location.pathname));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    if (slug) return;
    if (docs.length === 0) return;
    const preferred = docs.find((d) => d.slug === "developers") ?? docs[0];
    if (!preferred) return;
    window.history.replaceState({}, "", toDeveloperPath(preferred.slug));
    setSlug(preferred.slug);
  }, [docs, slug]);

  const activeSlug = slug ?? "developers";
  const selectedMeta = useMemo(() => docs.find((d) => d.slug === activeSlug) ?? null, [docs, activeSlug]);

  const openDoc = (nextSlug: string) => {
    window.history.pushState({}, "", toDeveloperPath(nextSlug));
    setSlug(nextSlug);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="devdocs">
      <aside className="devdocs__sidebar">
        <h1 className="devdocs__brand">TheTavlo Docs</h1>
        <p className="devdocs__subtitle">Developer documentation</p>

        {listLoading && <p className="devdocs__state">Cargando documentación...</p>}
        {listError && <p className="devdocs__state devdocs__error">{listError}</p>}

        {!listLoading && !listError && (
          <ul className="devdocs__list">
            {docs.map((item) => (
              <li key={item.slug}>
                <button
                  type="button"
                  className={`devdocs__item ${item.slug === activeSlug ? "is-active" : ""}`}
                  onClick={() => openDoc(item.slug)}
                >
                  <span className="devdocs__item-title">{item.title}</span>
                  <span className="devdocs__item-path">{item.relativePath}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>

      <main className="devdocs__main">
        {!slug && !listLoading && docs.length === 0 && (
          <p className="devdocs__state">No hay documentos markdown disponibles.</p>
        )}

        {docLoading && <p className="devdocs__state">Cargando documento...</p>}
        {docError && <p className="devdocs__state devdocs__error">{docError}</p>}

        {!docLoading && !docError && doc && (
          <article>
            <header className="devdocs__header">
              <h2 className="devdocs__title">{doc.title}</h2>
              <p className="devdocs__meta">
                {doc.relativePath} · Actualizado: {new Date(doc.updatedAt).toLocaleString()}
              </p>
              {doc.summary && <p className="devdocs__summary">{doc.summary}</p>}
            </header>
            <MarkdownHtml html={doc.html} className="devdocs__content" />
          </article>
        )}

        {!docLoading && !docError && !doc && selectedMeta && (
          <p className="devdocs__state">Selecciona un documento.</p>
        )}
      </main>
    </div>
  );
}
