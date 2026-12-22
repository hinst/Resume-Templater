# Resume Templater

CLI that generates cover letters and resumes as `.odt` files from unpacked ODT
templates (plain XML, Git-friendly) and data files. German (`de`) and English
(`en`) cover-letter and resume templates are included; the `language` key
selects exactly one per run. Resume templates are driven by a single YAML file.

## Quick start

```sh
npm install
npm run build
node dist/index.js examples/personal.example.json examples/job.example.txt
node dist/index.js resume examples/resume.example.yaml
node dist/index.js resume examples/resume.example.de.yaml
```

Output is written to `output/cover-letter-<language>.odt` /
`output/resume-<language>.odt`. Use `-o <path>` /
`--output <path>` to set the output `.odt` file path (the PDF, if exported,
lands next to it). Data files are required; running without them prints the
usage text.

LibreOffice (Windows, standard install locations) is auto-detected for
PDF export; ODT generation works without it. When a PDF is exported, the
result is checked for length — a cover letter must fit on 1 page, a resume
on 2 pages (content flows freely). Longer documents are
rejected with a non-zero exit code (files are kept for inspection).

## Input files

Cover letters take two files:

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

Resumes take one file (`resume-templater resume <resume.yaml>`):

- **Resume data** — YAML file (`examples/resume.example.yaml`,
  `examples/resume.example.de.yaml`) with contact
  fields plus lists for `highlights`, `experience`, `education`, `languages`
  and `skillSections` (headed bullet lists, nestable up to 3 levels). Both
  templates use bullet lists only (experience entries read
  `period ❖ company ❖ role` with grey `❖` delimiters and nested
  responsibility bullets; `company` is optional and the entry then reads
  `period ❖ role`).
  `language: de|en` selects the template. An optional `photo` key
  (German resumes only) points to a JPEG or PNG (path relative to the YAML
  file or absolute); it is embedded on page 1, scaled to fit a ~1.5in square
  at the right margin (aspect ratio preserved, right-aligned). Runs of
  whitespace in bullet text collapse to single spaces; bare `http(s)://`
  URLs become hyperlinks, with wrapping punctuation (parentheses, quotes,
  trailing commas/periods) kept as plain text. Quote YAML strings containing
  `": "`. Real data goes in `data/` (git-ignored); only `*.example.*` files
  belong in git.

### Optional resume metadata

Add a top-level field to an English or German resume YAML file:

```yaml
pdfMetadataFile: metadata.txt
```

The path can be absolute or relative to the YAML file. The CLI reads the
UTF-8 text into the Subject property of the ODT and exported PDF. The text
doesn't appear on the pages. Anyone with the document can inspect its
properties, so only include information you intend to share. AI tools that
extract only page text will miss this field.

## Scripts

| Command         | Purpose                       |
| --------------- | ----------------------------- |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm run dev`   | Watch-mode build              |
| `npm test`      | Build + run Node test runner  |
| `npm run check` | Biome lint + format (write)   |
