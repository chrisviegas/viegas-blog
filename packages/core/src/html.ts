const escapeText = (text: string) => text.replaceAll('<', '&lt;').replaceAll('>', '&gt;')

export const escapeHtml = (text: string) => escapeText(text.replaceAll('&', '&amp;')).replaceAll('"', '&quot;')

export const safeLink = (href: string) => /^(https?:\/\/|mailto:|\/(?![/\\])|#)/i.test(href.trim())

const words = (text: string) => new Set(text.split(' '))
const KEPT = words(
  'a abbr b blockquote br caption cite code dd del details dfn dl dt em figcaption figure h2 h3 h4 hr i img ins kbd li mark ol pre q s samp small strong sub summary sup table tbody td tfoot th thead tr u ul var',
)
/** Tags that only change the layout. They go away and what is inside them stays. */
const DROPPED = words('article center div font p picture section source span')
const VOID = words('br hr img')

const TAG = /<!--[\s\S]*?-->|<(\/?)([a-z][a-z0-9-]*)((?:\s+[^\s"'<>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*\/?>/gi
const ATTRIBUTE = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g

/** The size in the name of an uploaded image, such as `photo-1200x800.webp`. */
const sizeOf = (href: string) => /-(\d+)x(\d+)\.\w+$/.exec(href)

/** An image that takes its place on the page before it loads. `width` makes it smaller. */
export function imageTag(href: string, alt: string, title?: string | null, width?: string): string {
  if (!safeLink(href)) return escapeHtml(alt)
  const size = sizeOf(href)
  const box = size ? ` width="${size[1]}" height="${size[2]}"` : ''
  const smaller = width && /^\d+(px|%)?$/.test(width) ? ` style="width:${/\d$/.test(width) ? `${width}px` : width}"` : ''
  const name = title ? ` title="${escapeHtml(title)}"` : ''
  return `<img src="${escapeHtml(href)}" alt="${escapeHtml(alt)}"${name}${box}${smaller} loading="lazy" decoding="async">`
}

function openTag(name: string, source: string): string {
  const given = new Map([...source.matchAll(ATTRIBUTE)].map((m) => [m[1]!.toLowerCase(), m[2] ?? m[3] ?? m[4] ?? '']))
  const plain = (key: string) => (given.get(key) ?? '').replaceAll('&amp;', '&')
  if (name === 'img') return imageTag(plain('src'), plain('alt'), plain('title'), given.get('width'))
  if (name === 'a' && safeLink(plain('href'))) return `<a href="${escapeHtml(plain('href'))}">`
  if (name === 'details' && given.has('open')) return '<details open>'
  if (name === 'abbr' && given.has('title')) return `<abbr title="${escapeHtml(plain('title'))}">`
  return `<${name}>`
}

/**
 * Cleans the HTML inside a Markdown text. Common tags stay, without attributes that could run code. Any other tag shows
 * as text. It also closes what was left open, so one post cannot break the page around it.
 */
export class HtmlCleaner {
  #open: string[] = []

  clean(html: string): string {
    let out = ''
    let end = 0
    for (const match of html.matchAll(TAG)) {
      out += escapeText(html.slice(end, match.index)) + this.#tag(match)
      end = match.index + match[0].length
    }
    return out + escapeText(html.slice(end))
  }

  #tag([whole, slash, tag, attributes]: RegExpExecArray): string {
    if (!tag) return ''
    const name = tag.toLowerCase()
    if (DROPPED.has(name)) return ''
    if (!KEPT.has(name)) return escapeText(whole)
    if (!slash) {
      if (!VOID.has(name)) this.#open.push(name)
      return openTag(name, attributes ?? '')
    }
    const at = this.#open.lastIndexOf(name)
    return at < 0 ? '' : this.#closeFrom(at)
  }

  #closeFrom(at: number): string {
    return this.#open.splice(at).reverse().map((name) => `</${name}>`).join('')
  }

  /** The end of every tag still open. */
  close(): string {
    return this.#closeFrom(0)
  }
}
