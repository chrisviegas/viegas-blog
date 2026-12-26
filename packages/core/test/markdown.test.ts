import { expect, test } from 'vitest'
import { loadPaint } from '../src/code.ts'
import { countWords, languagesIn, readingMinutes, renderPost, summaryOf, titleOf } from '../src/markdown.ts'

test('the title is the first line that starts with #', () => {
  expect(titleOf('\n# One *SQLite* file\n\nText')).toBe('One SQLite file')
  expect(titleOf('Text\n\n# Later')).toBe('')
  expect(titleOf('## Smaller')).toBe('')
  expect(titleOf('')).toBe('')
})

test('the title is not repeated in the body', () => {
  expect(renderPost('# Title\n\nText').html).toBe('<p>Text</p>\n')
})

test('the summary is the first sentence, without marks', () => {
  expect(summaryOf('# T\n\n![x](/a.png)\n\nI use [Pila](/pila) *every* day. It works.')).toBe('I use Pila every day.')
  expect(summaryOf('# T\n\n## Heading\n\n- item')).toBe('')
  expect(summaryOf('# T\n\nA & B')).toBe('A & B')
  expect(summaryOf(`# T\n\n${'word '.repeat(60)}`).length).toBeLessThanOrEqual(160)
})

test('raw HTML and unsafe links do not run', () => {
  const md = [
    '# T',
    '<script>alert(1)</script>',
    '<b onclick=x>hi</b> <img src="/a.png" onerror="alert(1)">',
    '[a](javascript:alert(1)) [b](JAVASCRIPT:alert(1)) [c](  javascript:alert(1))',
    '[d](&#106;avascript:alert(1)) [e](&#x6a;avascript:alert(1)) [f](java&#x09;script:alert(1)) [g](java&#x0a;script:alert(1))',
    '[h](//evil.com) [i](/\\evil.com) [j](https:evil) ![k](data:text/html,x)',
    '<a href="javascript:alert(1)">x</a> <a href="&#106;avascript:alert(1)">y</a> <a href="java&#x09;script:alert(1)">z</a> <a href="  javascript:alert(1)">w</a> <a href="/\\evil.com">v</a>',
  ].join('\n\n')
  const { html } = renderPost(md)
  expect(html).not.toMatch(/<script|<b |onerror|onclick|href=|src="data:|\/\/evil|\/\\evil/i)
  expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
  expect(html).toContain('<b>hi</b>')
  expect(html).toContain('<img src="/a.png" alt="" loading="lazy" decoding="async">')
})

test('HTML cleaning keeps safe tags, closes unclosed tags, drops stray tags and comments, and keeps generics', () => {
  const md = [
    'Use Array<string> and Promise<void> here.',
    '<!-- hidden comment -->',
    'Before <!-- inline\ncomment --> after.',
    'stray </b> and </details>',
    '<details open><summary>More</summary>\n\nInside **details**\n\n</details>',
    '<abbr title="HyperText Markup Language">HTML</abbr> <kbd>Ctrl</kbd> <mark>hi</mark> H<sub>2</sub>O x<sup>2</sup>',
    '<img src="/photo.webp" alt="small" width="200">',
    'Inline `<script>x</script>` and fenced:',
    '```html\n<script>alert(1)</script>\n```',
  ].join('\n\n')
  const { html } = renderPost(md)
  expect(html).toContain('Array&lt;string&gt;')
  expect(html).toContain('Promise&lt;void&gt;')
  expect(html).not.toContain('hidden comment')
  expect(html).not.toContain('inline\ncomment')
  expect(html).not.toContain('</b>')
  expect(html).toContain('<details open><summary>More</summary>')
  expect(html).toContain('<strong>details</strong>')
  expect(html).toContain('<abbr title="HyperText Markup Language">HTML</abbr>')
  expect(html).toContain('<kbd>Ctrl</kbd>')
  expect(html).toContain('<mark>hi</mark>')
  expect(html).toContain('H<sub>2</sub>O x<sup>2</sup>')
  expect(html).toContain('style="width:200px"')
  expect(html).toContain('<code>&lt;script&gt;x&lt;/script&gt;</code>')
  expect(html).not.toMatch(/<script/i)

  expect(renderPost('<b>bold only').html).toBe('<p><b>bold only</p>\n</b>')
  expect(renderPost('<details><summary>Open</summary>\n\nBody').html).toMatch(/<\/details>$/)
  expect(renderPost('Before\n\n<!-- unclosed').html).toContain('&lt;!-- unclosed')
})

test('an image gets its size from the file name and captions become figures', () => {
  expect(renderPost('![A cat](https://x.com/images/abc-1200x800.webp)').html).toContain(
    '<img src="https://x.com/images/abc-1200x800.webp" alt="A cat" width="1200" height="800" loading="lazy" decoding="async">',
  )
  expect(renderPost('![A cat](/cat.webp "On the sill")').html).toBe(
    '<figure><img src="/cat.webp" alt="A cat" title="On the sill" loading="lazy" decoding="async"><figcaption>On the sill</figcaption></figure>\n',
  )
  expect(renderPost('![Bad](javascript:alert(1) "cap")').html).toBe('<p>Bad</p>\n')
})

test('headings clamp to h2-h4, deduplicate ids, and omit empty ids', () => {
  const { html } = renderPost('# T\n\nx\n\n# Another\n\n## Setup\n\n## Setup-1\n\n## Setup\n\n## Setup\n\n## 日本語\n\n##### Deep')
  expect(html).toContain('<h2 id="another">Another</h2>')
  expect(html).toContain('<h2 id="setup">Setup</h2>')
  expect(html).toContain('<h2 id="setup-1">Setup-1</h2>')
  expect(html).toContain('<h2 id="setup-2">Setup</h2>')
  expect(html).toContain('<h2 id="setup-3">Setup</h2>')
  expect(html).toContain('<h2>日本語</h2>')
  expect(html).toContain('<h4 id="deep">Deep</h4>')
})

test('footnotes handle undefined, repeated, nested, multi-paragraph, code, lists, tables, and unused notes', async () => {
  const md = [
    '# T',
    'Start[^a], again[^a], missing[^nope], code `[^a]`, and table:',
    '- list item[^list]',
    '| Col |\n| --- |\n| cell[^tbl] |',
    '```txt\n[^a]\n```',
    '[^unused]: Never shown[^ghost].',
    '[^ghost]: Should not appear.',
    '[^a]: First paragraph referencing[^nested] and [docs][d].\n\n  Second paragraph.\n\n  ```ts\n  if (ok) {\n    run()\n  }\n  ```',
    '[^nested]: Inside a note.',
    '[^list]: From a list.',
    '[^tbl]: From a table.',
    '[d]: https://example.com',
  ].join('\n\n')
  const paint = await loadPaint(md)
  const { html } = renderPost(md, paint)

  expect(html).toContain('id="note-from-1"')
  expect(html.match(/id="note-from-1"/g)?.length).toBe(1)
  expect(html.match(/href="#note-1"/g)?.length).toBe(2)
  expect(html).toContain('missing[^nope]')
  expect(html).toContain('<code>[^a]</code>')
  expect(html).toContain('<li id="note-1">')
  expect(html).toContain('<li id="note-2">')
  expect(html).toContain('<li id="note-3">')
  expect(html).toContain('<li id="note-4">')
  expect(html).toContain('id="note-from-4"')
  expect(html).toContain('href="#note-from-4"')
  expect(html).not.toContain('Never shown')
  expect(html).not.toContain('Should not appear')
  expect(html).toContain('<a href="https://example.com">docs</a>')
  expect(html).toContain('Second paragraph.')
  expect(html.replace(/<[^>]+>/g, '')).toContain('  run()')
  expect(html).toContain('--code-token-keyword')
})

test('callouts handle every kind, lists, code, title-only, reference links, and same-line text', () => {
  for (const kind of ['NOTE', 'TIP', 'IMPORTANT', 'WARNING', 'CAUTION']) {
    const label = kind[0] + kind.slice(1).toLowerCase()
    const { html } = renderPost(`> [!${kind}]\n> Body text.`)
    expect(html).toContain(`<p class="callout">${label}</p>`)
    expect(html).toContain('<p>Body text.</p>')
  }

  expect(renderPost('> [!note]\n> - one\n> - two').html).toContain('<p class="callout">Note</p>\n<ul>')
  expect(renderPost('> [!tip]\n> ```ts\n> const x = 1\n> ```').html).toContain('<p class="callout">Tip</p>\n<pre>')
  expect(renderPost('> [!WARNING]').html).toBe('<blockquote>\n<p class="callout">Warning</p>\n</blockquote>\n')
  expect(renderPost('> [!NOTE]\n> See [docs][d].\n\n[d]: https://example.com').html).toContain(
    '<a href="https://example.com">docs</a>',
  )
  expect(renderPost('> [!NOTE]  \n> Next line.').html).toContain('<p class="callout">Note</p>\n<p>Next line.</p>')

  const sameLine = renderPost('> [!NOTE] Same line text.\n\n> [!NOTE] *italic*').html
  expect(sameLine).not.toContain('class="callout"')
  expect(sameLine).toContain('[!NOTE] Same line text.')
})

test('reference links, nested quotes, empty text, and Windows line endings work', () => {
  const ref = renderPost('[full][a], [b][], [c], [bad][x]\n\n[a]: https://a.test "A"\n[b]: /b\n[c]: #c\n[x]: javascript:alert(1)').html
  expect(ref).toContain('<a href="https://a.test" title="A">full</a>')
  expect(ref).toContain('<a href="/b">b</a>')
  expect(ref).toContain('<a href="#c">c</a>')
  expect(ref).not.toContain('javascript:')

  const nested = renderPost('> one\n> > two\n> > > three').html
  expect(nested.match(/<blockquote>/g)?.length).toBe(3)

  expect(renderPost('')).toEqual({ title: '', html: '' })
  expect(renderPost('   \n\n  ')).toEqual({ title: '', html: '' })

  const win = '# Win Title\r\n\r\n> [!NOTE]\r\n> Note[^1].\r\n\r\n[^1]: Footnote.\r\n'
  expect(titleOf(win)).toBe('Win Title')
  expect(renderPost(win).html).toContain('<p class="callout">Note</p>')
  expect(renderPost(win).html).toContain('<li id="note-1">')
})

test('code blocks handle unknown languages, aliases, info strings, and keep metadata identical with paint', async () => {
  const md = [
    '# Same Title',
    'First sentence for the summary. Second sentence.',
    '```unknownlang\nhello()\n```',
    '```js\nconst a = 1\n```',
    '```ts title="x"\nconst b: number = 2\n```',
    '```sh\necho hi\n```',
    '```yml\nkey: value\n```',
    '```py\ndef f(): return 1\n```',
  ].join('\n\n')

  expect(await loadPaint('```notalang\nfoo\n```')).toBeUndefined()
  const paint = await loadPaint(md)
  expect(paint).toBeDefined()

  const plain = renderPost(md)
  const colored = renderPost(md, paint)

  expect(colored.title).toBe(plain.title)
  expect(titleOf(md)).toBe('Same Title')
  expect(summaryOf(md)).toBe('First sentence for the summary.')
  expect(countWords(colored.html)).toBe(countWords(plain.html))
  expect(readingMinutes(colored.html)).toBe(readingMinutes(plain.html))
  expect(colored.html).toContain('<code class="language-unknownlang">hello()\n</code>')
  expect(colored.html).toContain('<code class="language-ts"><span class="line">')
  expect(colored.html).toContain('<code class="language-js"><span class="line">')
  expect(colored.html).toContain('<code class="language-sh"><span class="line">')
  expect(colored.html).toContain('<code class="language-yml"><span class="line">')
  expect(colored.html).toContain('<code class="language-py"><span class="line">')
})

test('mermaid blocks render as escaped diagram source, skip Shiki, ignore summary, and count like images', async () => {
  const diagram = '```mermaid\nflowchart LR\n  A[Start <script>] --> B[End]\n```'
  const md = `# Diagrams\n\n${diagram}\n\nReal summary sentence.`

  expect(languagesIn(md)).toEqual([])
  expect(await loadPaint(md)).toBeUndefined()
  expect(summaryOf(md)).toBe('Real summary sentence.')
  expect(summaryOf(`# Only diagram\n\n${diagram}`)).toBe('')

  const { html } = renderPost(md)
  expect(html).toContain('<pre class="diagram"><code>flowchart LR\n  A[Start &lt;script&gt;] --&gt; B[End]\n</code></pre>')
  expect(countWords(html)).toBe(3)
  expect(readingMinutes(renderPost(`# T\n\n${'```mermaid\nflowchart LR\n  A --> B\n```\n\n'.repeat(20)}`).html)).toBe(2)
})

test('a 200 KB post stays fast', () => {
  const body = 'A regular paragraph with *emphasis*, `code`, [a link](https://example.com), and Array<string>.\n\n'.repeat(2100)
  const md = `# Big\n\n${body}\n<!-- ${'x'.repeat(20000)}\n\n<a ${'b=1 '.repeat(1000)}`
  expect(md.length).toBeGreaterThan(200_000)
  const start = performance.now()
  const { html } = renderPost(md)
  const elapsed = performance.now() - start
  expect(html.length).toBeGreaterThan(200_000)
  expect(elapsed).toBeLessThan(2000)
})

test('the reading time counts words in any block, and images', () => {
  const minutes = (text: string) => readingMinutes(renderPost(`# Title\n\n${text}`).html)
  expect(countWords(renderPost('# Title\n\nOne *two*\n\n- three\n- four\n\n`five`').html)).toBe(5)
  expect(minutes('')).toBe(1)
  expect(minutes('word '.repeat(238 * 3))).toBe(3)
  expect(minutes(`- ${'word '.repeat(238 * 2)}`)).toBe(2)
  expect(minutes('![](/a.webp)\n\n'.repeat(20))).toBe(2)
})
