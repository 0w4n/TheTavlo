import DOMPurify from "dompurify";
import { useMemo } from "react";

const SANITIZE_CONFIG = {
  USE_PROFILES: { html: true },
  FORBID_TAGS: ["style", "form", "input", "button", "select", "option", "textarea"],
  FORBID_ATTR: ["style"],
};

let purifier: ReturnType<typeof DOMPurify> | undefined;

function getPurifier() {
  if (purifier) return purifier;
  purifier = DOMPurify(window);
  purifier.addHook("afterSanitizeAttributes", (node) => {
    if (node.tagName === "A" && node.hasAttribute("href")) {
      node.setAttribute("target", "_blank");
      node.setAttribute("rel", "noopener noreferrer");
    }
  });
  return purifier;
}

export function sanitizeMarkdownHtml(html: string): string {
  return getPurifier().sanitize(html, SANITIZE_CONFIG);
}

export function MarkdownHtml({ html, className }: { html: string; className?: string }) {
  const safe = useMemo(() => sanitizeMarkdownHtml(html), [html]);
  return <div className={className} dangerouslySetInnerHTML={{ __html: safe }} />;
}
