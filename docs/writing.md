# Writing

A post is Markdown. Its first line is the title, and publishing fails without one:

```md
# A title

The first paragraph.
```

The draft is saved while you type, and a copy stays in the browser until the server has it. Readers see nothing until you press Publish.

## Markdown

GitHub Flavored Markdown works: headings, lists, task lists, tables, quotes, links and code blocks with syntax colors. These work too:

| What | How |
| --- | --- |
| Footnote | `[^1]` in the text, and `[^1]: The note.` on its own line |
| Callout | `> [!NOTE]` as the first line of a quote. Also `TIP`, `IMPORTANT`, `WARNING` and `CAUTION` |
| Image with a caption | `![What it shows](address "The caption")` alone in a paragraph |
| Diagram | A code block with the language `mermaid` |
| HTML | `<details>`, `<summary>`, `<kbd>`, `<mark>`, `<sub>`, `<sup>`, `<del>`, `<abbr>`, `<dl>`, tables and `<img>` with a size |

Other HTML is removed. Math formulas are not supported.

## Keys

Use Cmd in place of Ctrl on a Mac.

| Key | What it does |
| --- | --- |
| Ctrl+B, Ctrl+I | Bold, italic |
| Ctrl+E | Code |
| Ctrl+Shift+X | Strikethrough |
| Ctrl+K | Link |
| Ctrl+Enter | Check or uncheck a task |
| Tab, Shift+Tab | Next or previous table cell, or indent a list or code |
| Enter | Continue a list, a quote or a table |
| Ctrl+F | Find |
| Ctrl+S | Save now |

## Images

Paste an image or drop it on the text. The browser makes it at most 2000 pixels on its longest side and converts it to WebP when that makes the file smaller. GIFs stay as they are. The limit is 4 MB after that.

## Versions

Every publish keeps a copy. The Versions screen shows them, and restoring one puts its text in the draft. Readers see it only after you press Update.

## Projects

The Projects screen adds, edits, orders and deletes the projects on the home page. Each one has a name of up to 80 characters, a description of up to 300, and an optional website, repo and image. The name links to the website, and the repo shows as a "Code" link. The image can be pasted or dropped anywhere on the page. Changes show up on the blog right away.

The rest of the home page is in `apps/blog/app/page.tsx` and `apps/blog/app/contact.tsx`.
