import { Link } from "react-router-dom";
import Icon from "#shared/ui/atoms/icons";
import { useDocumentTitle } from "#core/routing/useDocumentTitle";
import { MARKETPLACE_PATHS } from "#core/routing/marketplacePaths";

const SECTIONS = [
  {
    to: MARKETPLACE_PATHS.templates,
    icon: "IconTemplate",
    title: "Plantillas",
    description: "Crea un panel nuevo a partir de una plantilla y ahórrate la configuración.",
  },
  {
    to: MARKETPLACE_PATHS.plugins,
    icon: "IconPuzzle",
    title: "Plugins",
    description: "Instala plugins para añadir widgets nuevos a tus paneles.",
  },
] as const;

/** `/marketplace` — resumen con una entrada a cada sección. */
export default function MarketplacePage() {
  useDocumentTitle("Marketplace");

  return (
    <section className="page-view" aria-labelledby="mkt-overview-title">
      <h1 id="mkt-overview-title" className="page-view__title">
        Marketplace
      </h1>
      <ul className="mkt-overview">
        {SECTIONS.map((section) => (
          <li key={section.to}>
            <Link className="mkt-overview__card" to={section.to}>
              <h2 className="mkt-overview__title">
                <span aria-hidden="true">
                  <Icon name={section.icon} />
                </span>
                {section.title}
              </h2>
              <p className="mkt-overview__text">{section.description}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
