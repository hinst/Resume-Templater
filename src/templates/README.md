# Cover Letter & Resume Templates

Unpacked ODT packages (plain XML, no ZIP) so Git diffs stay readable.
To produce a valid `.odt`, zip the folder contents with `mimetype` as the
**first entry, stored uncompressed**; all other files may be deflated.

## Templates

- `cover-letter-de/` — German cover letter (DIN-5008-style layout, de-DE language)
- `cover-letter-en/` — English cover letter
- `resume-de/` — German resume (de-DE language, bullet lists only)
- `resume-en/` — English resume (bullet lists only)

Resumes must fit on 2 pages (checked by the CLI after PDF export); content
flows freely.

Each package contains: `mimetype`, `content.xml`, `styles.xml`, `meta.xml`,
`META-INF/manifest.xml`. Personal data, thumbnails, editor settings and
revision IDs from the source documents were removed.

XML is pretty-printed structurally only: text inside `<text:p>` stays on one
line, because whitespace there is significant in ODF.

## Placeholders

Templates are rendered with [Eta](https://eta.js.org/): `<%= it.key %>`
interpolates an escaped value, `<% ... %>` runs JavaScript (used for the
body-paragraph loop).

### Cover letters

| Placeholder                                                      | Meaning                                             | de  | en  |
| ---------------------------------------------------------------- | --------------------------------------------------- | --- | --- |
| `<%= it.firstName %>` `<%= it.lastName %>`                       | Sender name (header, signature, `meta.xml` title)   | ✓   | ✓   |
| `<%= it.city %>` `<%= it.country.de %>` / `<%= it.country.en %>` | Sender location (country name per language)         | ✓   | ✓   |
| `<%= it.phone %>` `<%= it.email %>`                              | Sender contact                                      | ✓   | ✓   |
| `<%= it.linkedinUrl %>`                                          | LinkedIn profile (footer hyperlink + label)         | ✓   | ✓   |
| `<%= it.companyName %>`                                          | Employer name                                       | ✓   | ✓   |
| `<%= it.recipientName %>`                                        | Contact person / team                               | ✓   | ✓   |
| `<%= it.address1 %>` `<%= it.address2 %>`                        | Employer address (two lines, **optional**)          | ✓   | ✓   |
| `<%= it.date %>`                                                 | Localized date                                      | ✓   | ✓   |
| `<%= it.jobTitle %>`                                             | Position (subject line is fixed per language)       | ✓   | ✓   |
| `it.bodyParagraphs` (loop, see below)                            | Body paragraphs, any number (first is the greeting) | ✓   | ✓   |

Both templates loop over the `bodyParagraphs` array from the job file body:

```xml
<% it.bodyParagraphs.forEach(function (paragraph) { %>
<text:p text:style-name="Body"><%= paragraph %></text:p>
<% }) %>
```

The address lines are optional: job ads often omit the company address, so
both templates guard them with `Object.hasOwn` and skip the line (including
its `<text:line-break/>`) when the key is absent:

```xml
<% if (Object.hasOwn(it, 'address1')) { %><text:line-break/><%= it.address1 %><% } %>
```

All other placeholders remain strict: a missing key throws.

Fixed per-language text: subject prefix ("Bewerbung als" / "Application for
the position of"), closing ("Mit freundlichen Grüßen" / "Best regards,") and
the document-title prefix in `meta.xml` ("Anschreiben -" / "Cover Letter -").

### Resumes (`resume-de`, `resume-en`)

Driven by one YAML file, parsed and validated by `src/resumeData.ts`
(`parseResumeYaml`); see `examples/resume.example.yaml` for the full schema.

| Placeholder / loop                           | Meaning                                                                                                                                                                                                           |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `it.firstName` `it.lastName`                 | Name (upper-cased heading, `meta.xml` title "Lebenslauf - …" / "Resume - …")                                                                                                                                      |
| `it.headline`                                | Professional title under the name                                                                                                                                                                                 |
| `it.phone` `it.email` `it.city` `it.country` | Contact bullet list (email is a `mailto:` link)                                                                                                                                                                   |
| `it.workPermit` `it.githubUrl`               | Optional contact bullets (skipped when absent)                                                                                                                                                                    |
| `it.photo`                                   | Optional photo frame on page 1 (skipped when absent; see below)                                                                                                                                                   |
| `it.linkedinUrl`                             | LinkedIn bullet (hyperlink + label)                                                                                                                                                                               |
| `it.highlights` (loop)                       | Highlights bullet list                                                                                                                                                                                            |
| `it.experience` (loop)                       | `period ❖ company ❖ role` bullet (grey `❖` via the `Delimiter` text style; optional `company` is skipped when absent, leaving `period ❖ role`) with nested `Projekt: …` / `Project: …` and responsibility bullets |
| `it.education` (loop)                        | `period, institution` bullet with nested degree bullet                                                                                                                                                            |
| `it.languages` (loop)                        | `name: level` bullet                                                                                                                                                                                              |
| `it.skillSections` (loop)                    | Section heading + bullet list per section                                                                                                                                                                         |

In experience and education the time range gets a lightgrey `#dddddd`
background via the `Period` text style; one space of padding on each side
(`<text:s/>`) is included inside the highlighted span. In education the
separating comma sits inside the span too, so it never follows a space.

Bullet text arrives pre-split into `segments` (plain text and hyperlinks):
`parseResumeYaml` collapses whitespace and turns bare `http(s)://` words into
link segments. The template defines two Eta helper functions: `renderInline`
(emits segments, wrapping URLs in `<text:a>`) and `renderBullets` (emits
`<text:list>` recursively for nested `items`, max 3 levels). Both resumes
use `BulletList` everywhere; because experience responsibilities nest one
level below the job bullet, `BulletList` defines 4 levels (• ◦ ▪ •).

Fixed per-language text: section headings (Kurzprofil / Berufserfahrung /
Studium / Sprachen vs. Highlights / Professional Experience / Education /
Languages), contact labels (Telefon / E-Mail / Wohnort / Aufenthaltstitel vs.
Phone / Email / Location / Work permit) and the `Projekt:` / `Project:`
labels. Skill-section headings come from the data.

The optional `photo` YAML key names a JPEG or PNG file (relative to the YAML
file). The CLI (`src/index.ts`) reads it, detects format and pixel dimensions
(`src/image.ts`, no dependencies), scales it to fit the 1.5146in square at
the right page margin (aspect ratio preserved, right-aligned, top at
1.6075in — same placement as the source document) and passes
`it.photo = { href, mimeType, x, y, width, height }` to the template. The
binary is added to the package as `Pictures/photo.<ext>` via `packOdt`'s
`extraFiles` parameter, and `META-INF/manifest.xml` gets a matching
`<manifest:file-entry>` (both guarded by `Object.hasOwn(it, 'photo')`).
The frame uses the `Photo` graphic style (page-anchored, run-through wrap,
as in the source document).

Substitution is handled by `src/xmlTemplate.ts` (`renderTemplate`, backed by
Eta) and applied to `content.xml`, `styles.xml` (the cover-letter LinkedIn link
lives in the master-page footer in `styles.xml`) and `meta.xml` (the document
title shown by PDF viewers and browsers): interpolated values are XML-escaped (`& < > " '`), newlines become
`<text:line-break/>`, and missing keys or malformed tags throw. Whitespace is
preserved verbatim (`autoTrim: false`) because it is significant inside
`<text:p>`.

See the [root README](../../README.md) for CLI usage and input file formats.

**Important:** substitution requires each Eta tag (`<% ... %>` / `<%= ... %>`) to
be intact in the XML. Never re-save these templates in LibreOffice — it may
split tags across `<text:span>` runs (spell-check/rsid-style editing
artifacts), which breaks matching. Edit the XML by hand only.
