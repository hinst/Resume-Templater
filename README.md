# Resume Templater

CLI that generates cover letters as `.odt` files from unpacked ODT templates
(plain XML, Git-friendly) and two data files. German (`de`) and English (`en`)
templates are included; the `language` key selects exactly one per run.

## Quick start

```sh
npm install
npm run build
node dist/index.js examples/personal.example.json examples/job.example.txt
```

Output is written to `output/cover-letter-<language>.odt`. Running without
arguments packs the templates as-is (no substitution).

LibreOffice (Windows, standard install locations) is auto-detected for future
PDF export; ODT generation works without it.

## Input files

- **Personal data** — flat JSON object of string values (`examples/personal.example.json`).
  Real data goes in `data/` (git-ignored); only `*.example.json` belongs in git.
- **Job data** — plain text with a `---`-fenced `key: value` header and a body
  whose blank-line-separated paragraphs become the `bodyParagraphs` list that
  templates loop over (`examples/job.example.txt`). A required `language: de|en`
  header key picks the template. Job data wins on overlapping keys. The letter
  date is always the current date, formatted for the selected language
  (`1. Januar 2026` / `1 January 2026` style); a `date` header key is rejected.

Substitution uses the [Eta](https://eta.js.org/) template engine
(`<%= it.key %>` tags). Values are XML-escaped, newlines become
`<text:line-break/>`; missing keys or malformed tags throw. See
[src/templates/README.md](src/templates/README.md) for the placeholder list and
template editing rules — **never re-save templates in LibreOffice**, it can
split `<%= ... %>` tags across XML runs and break substitution.

## Scripts

| Command         | Purpose                       |
| --------------- | ----------------------------- |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm run dev`   | Watch-mode build              |
| `npm test`      | Build + run Node test runner  |
| `npm run check` | Biome lint + format (write)   |
