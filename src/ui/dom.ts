type Attrs = Record<string, string | number | boolean | ((e: never) => void) | undefined>;

function fill(el: Element, attrs: Attrs, children: (Node | string)[]) {
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === false) continue;
    if (typeof value === "function") el.addEventListener(key, value as unknown as EventListener);
    else el.setAttribute(key, value === true ? "" : String(value));
  }
  // Strings become text nodes, so page and model text is never parsed as HTML.
  el.append(...children);
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  fill(el, attrs, children);
  return el;
}

export function s<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: (Node | string)[]
): SVGElementTagNameMap[K] {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  fill(el, attrs, children);
  return el;
}

/** Only web links are followed; anything else from a page is dropped. */
export const safeUrl = (url: string | undefined): string | undefined =>
  url && /^https?:\/\//i.test(url) ? url : undefined;
