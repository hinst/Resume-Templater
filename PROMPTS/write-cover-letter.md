# Write Cover Letter

Write a cover letter for the job I provide, using the Resume-Templater tool at
`C:\Dev\Resume-Templater`. My cover letters live in a separate repository — save
the job file and generated letter there, not in the tool repository.

## 1. Create a job file

Create a job file (plain text, UTF-8) in the cover-letter repository:

```text
---
language: en
companyName: Acme GmbH
recipientName: Hiring Team
address1: ExampleStreet 1
address2: 10115 Berlin
jobTitle: Senior Software Engineer
---

Dear Hiring Team,

Body paragraphs here, separated by blank lines.
```

### Header rules

- `language: de` or `en` (required) selects the template and letter language.
- `address1` / `address2` are optional; omit them if the job ad has no address.
- Do not add a `date` key — the tool inserts the current date automatically.
- Keys: letters, digits, underscores only; no duplicates. Values are plain
  strings (surrounding quotes are stripped).
- The body is only the middle of the letter: subject line, closing and
  signature come from the template. The greeting ("Dear …" / "Sehr geehrte
  …") is the first body paragraph.
- Write the body in the selected language, tailored to the job ad and my
  background (see `data/personal.json` and my existing letters for reference).

## 2. Generate the letter

Run from anywhere; use absolute paths:

```sh
node C:/Dev/Resume-Templater/dist/index.js C:/Dev/Resume-Templater/data/personal.json <job.txt> -o <letter.odt>
```

If `dist/` is missing, run `npm run build` in `C:\Dev\Resume-Templater` first.

Output: the `.odt` at the `-o` path, plus a `.pdf` next to it if LibreOffice is
installed. Without `-o`, output goes to `./output/cover-letter-<language>.odt`.

## 3. Fix errors and regenerate

Fix any reported errors (missing/malformed header keys throw) and regenerate.
