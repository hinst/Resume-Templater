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

| Placeholder                                                | Meaning                                       | de  | en  |
| ---------------------------------------------------------- | --------------------------------------------- | --- | --- |
| `${firstName}` `${lastName}`                               | Sender name (header + signature)              | ✓   | ✓   |
| `${city}` `${country}`                                     | Sender location                               | ✓   | ✓   |
| `${phone}` `${email}`                                      | Sender contact                                | ✓   | ✓   |
| `${linkedinUrl}`                                           | LinkedIn profile (hyperlink + label)          | ✓   | —   |
| `${companyName}`                                           | Employer name                                 | ✓   | ✓   |
| `${recipientName}`                                         | Contact person / team ("z. Hd." in de)        | ✓   | ✓   |
| `${companyStreet}` `${companyPostalCode}` `${companyCity}` | Employer address                              | ✓   | —   |
| `${date}`                                                  | Letter date, pre-formatted for the locale     | ✓   | ✓   |
| `${jobTitle}`                                              | Position (subject line is fixed per language) | ✓   | ✓   |
| `${salutation}`                                            | Greeting line                                 | ✓   | ✓   |
| `${bodyParagraph1}` … `${bodyParagraph4}`                  | Body paragraphs                               | ✓   | ✓   |

Fixed per-language text: subject prefix ("Bewerbung als" / "Application for
the position of") and closing ("Mit freundlichen Grüßen" / "Best regards,").

Substitution is handled by `src/xmlTemplate.ts` (`renderTemplate`): values are
XML-escaped (`& < > " '`), newlines become `<text:line-break/>`, and missing
keys or malformed placeholders throw.

Run the CLI with two data files — personal data (flat JSON) and target-job
data (plain text with a SKILL.md-style `---`-fenced `key: value` header —
markdown in name only, the body is TXT — whose blank-line separated body
paragraphs become `bodyParagraph1` … `bodyParagraph4`):
`node dist/index.js examples/personal.example.json examples/job.example.txt`.
Job data wins on overlapping keys. An optional `language: de|en` header key
generates only that template; without it both language variants are built
(so the job file must then also carry the de-only address keys).

**Important:** substitution is a plain-text scan and requires each `${...}` to
be intact in the XML. Never re-save these templates in LibreOffice — it may
split placeholders across `<text:span>` runs (spell-check/rsid-style editing
artifacts), which breaks matching. Edit the XML by hand only.
