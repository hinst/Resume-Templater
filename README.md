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

Output is written to `output/cover-letter-<language>.odt`. Use `-o <path>` /
`--output <path>` to set the output `.odt` file path (the PDF, if exported,
lands next to it). Running without arguments packs the templates as-is
(no substitution, for debugging); this mode always writes to `./output` and
rejects `--output`.

LibreOffice (Windows, standard install locations) is auto-detected for
PDF export; ODT generation works without it. When a PDF is exported, the
result is checked to fit on a single page — a cover letter longer than
1 page is rejected with a non-zero exit code (files are kept for inspection).

## Input files

- **Personal data** — JSON object of string or localized-string values (`examples/personal.example.json`).
  Localized fields such as `country` are objects with `en` / `de` string values,
  used as `it.country.en` / `it.country.de` in the matching template.
  Real data goes in `data/` (git-ignored); only `*.example.json` belongs in git.
- **Job data** — plain text with a `---`-fenced `key: value` header and a body
  whose blank-line-separated paragraphs become the `bodyParagraphs` list that
  templates loop over (`examples/job.example.txt`); the greeting line is the
  first body paragraph. A required `language: de|en`
  header key picks the template. Job data wins on overlapping keys. The letter
  date is always the current date, formatted for the selected language
  (`1. Januar 2026` / `1 January 2026` style); a `date` header key is rejected.

## Scripts

| Command         | Purpose                       |
| --------------- | ----------------------------- |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm run dev`   | Watch-mode build              |
| `npm test`      | Build + run Node test runner  |
| `npm run check` | Biome lint + format (write)   |
