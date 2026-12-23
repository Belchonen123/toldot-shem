// A small DOM builder. Text always goes in as text nodes, never as markup,
// so nothing fetched from the network can inject HTML.

export type Child = Node | string | number | null | undefined | false | Child[];
type Attrs = Record<string, unknown>;

function append(parent: Node, child: Child): void {
  if (child === null || child === undefined || child === false) return;
  if (Array.isArray(child)) { child.forEach(c => append(parent, c)); return; }
  parent.appendChild(child instanceof Node ? child : document.createTextNode(String(child)));
}

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs?: Attrs | null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (value === null || value === undefined || value === false) continue;
      if (key === 'class') node.className = String(value);
      else if (key === 'dataset') Object.assign(node.dataset, value);
      else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value as EventListener);
      else if (value === true) node.setAttribute(key, '');
      else node.setAttribute(key, String(value));
    }
  }
  children.forEach(c => append(node, c));
  return node;
}

/** Hebrew text, marked up for direction and language. */
export function he<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs | null, ...children: Child[]): HTMLElementTagNameMap[K] {
  return el(tag, { lang: 'he', dir: 'rtl', ...(attrs ?? {}) }, ...children);
}

export function link(href: string, label: Child, attrs: Attrs = {}): HTMLAnchorElement {
  return el('a', { href, target: '_blank', rel: 'noopener', ...attrs }, label);
}

export function clear(node: Element): void {
  while (node.firstChild) node.removeChild(node.firstChild);
}

export function replace(node: Element, ...children: Child[]): void {
  clear(node);
  children.forEach(c => append(node, c));
}

/** Tidy text that may still carry stray markup or entities. */
export function cleanText(s: string): string {
  return s
    .replace(/<[^>]*>/g, '')
    .replace(/\{[פס]\}/g, ' ')            // open and closed section marks of the Torah scroll
    .replace(/&(nbsp|thinsp|ensp|emsp);/g, ' ')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, '’')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

/**
 * Sefaria's topic descriptions use [text](url) links and *emphasis*.
 * Links are kept only when they point at Sefaria; everything else becomes plain text.
 */
export function richText(s: string): Child[] {
  const out: Child[] = [];
  const re = /\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  const plain = (t: string) => cleanText(t.replace(/\*/g, '')) && out.push(t.replace(/\*/g, '').replace(/&amp;/g, '&'));
  for (let m = re.exec(s); m; m = re.exec(s)) {
    plain(s.slice(last, m.index));
    const href = m[2].replace(/&amp;/g, '&');
    out.push(/^https:\/\/www\.sefaria\.org\//.test(href) ? link(href, m[1]) : m[1]);
    last = m.index + m[0].length;
  }
  plain(s.slice(last));
  return out;
}

export const plural = (n: number, one: string, many = one + 's'): string => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;

const DATE = new Intl.DateTimeFormat('en', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
export const formatDate = (d: Date): string => DATE.format(d);
