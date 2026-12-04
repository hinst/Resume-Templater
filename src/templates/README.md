# Cover Letter Templates

Unpacked ODT packages (plain XML, no ZIP) so Git diffs stay readable.
To produce a valid `.odt`, zip the folder contents with `mimetype` as the
**first entry, stored uncompressed**; all other files may be deflated.

## Templates

- `cover-letter-de/` — German cover letter (DIN-5008-style layout, de-DE language)
- `cover-letter-en/` — English cover letter

Each package contains: `mimetype`, `content.xml`, `styles.xml`, `meta.xml`,
`META-INF/manifest.xml`. Personal data, thumbnails, editor settings and
revision IDs from the source documents were removed.

XML is pretty-printed structurally only: text inside `<text:p>` stays on one
line, because whitespace there is significant in ODF.

## Placeholders

Templates are rendered with [Eta](https://eta.js.org/): `<%= it.key %>`
interpolates an escaped value, `<% ... %>` runs JavaScript (used for the
body-paragraph loop).

| Placeholder                                                                     | Meaning                                       | de  | en  |
| ------------------------------------------------------------------------------- | --------------------------------------------- | --- | --- |
| `<%= it.firstName %>` `<%= it.lastName %>`                                      | Sender name (header + signature)              | ✓   | ✓   |
| `<%= it.city %>` `<%= it.country %>`                                            | Sender location                               | ✓   | ✓   |
| `<%= it.phone %>` `<%= it.email %>`                                             | Sender contact                                | ✓   | ✓   |
| `<%= it.linkedinUrl %>`                                                         | LinkedIn profile (footer hyperlink + label)   | ✓   | ✓   |
| `<%= it.companyName %>`                                                         | Employer name                                 | ✓   | ✓   |
| `<%= it.recipientName %>`                                                       | Contact person / team                         | ✓   | ✓   |
| `<%= it.address1 %>` `<%= it.address2 %>`                                       | Employer address (two lines, **optional**)    | ✓   | ✓   |
| `<%= it.date %>`                                                                | Localized date                                | ✓   | ✓   |
| `<%= it.jobTitle %>`                                                            | Position (subject line is fixed per language) | ✓   | ✓   |
| `<%= it.salutation %>`                                                          | Greeting line                                 | ✓   | ✓   |
| `it.bodyParagraphs` (loop, see below)                                           | Body paragraphs, any number                   | ✓   | ✓   |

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
the position of") and closing ("Mit freundlichen Grüßen" / "Best regards,").

Substitution is handled by `src/xmlTemplate.ts` (`renderTemplate`, backed by
Eta) and applied to `content.xml` and `styles.xml` (the LinkedIn link lives
in the master-page footer in `styles.xml`): interpolated values are XML-escaped (`& < > " '`), newlines become
`<text:line-break/>`, and missing keys or malformed tags throw. Whitespace is
preserved verbatim (`autoTrim: false`) because it is significant inside
`<text:p>`.

See the [root README](../../README.md) for CLI usage and input file formats.

**Important:** substitution requires each Eta tag (`<% ... %>` / `<%= ... %>`) to
be intact in the XML. Never re-save these templates in LibreOffice — it may
split tags across `<text:span>` runs (spell-check/rsid-style editing
artifacts), which breaks matching. Edit the XML by hand only.
