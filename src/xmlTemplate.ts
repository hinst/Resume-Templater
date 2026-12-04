/**
 * Minimal `${placeholder}` substitution for ODF XML.
 *
 * Deliberately no regex and no dependencies: placeholders are located with
 * `indexOf` scans, values are escaped character-by-character. This assumes
 * placeholders are intact in the source XML (never split across `<text:span>`
 * runs) — true for hand-maintained templates, but NOT guaranteed after
 * re-saving a template in LibreOffice. See src/templates/README.md.
 */

/** Escape a value so it is safe in XML text nodes and attribute values. */
export function escapeXml(value: string): string {
	let out = "";
	for (const ch of value) {
		switch (ch) {
			case "&":
				out += "&amp;";
				break;
			case "<":
				out += "&lt;";
				break;
			case ">":
				out += "&gt;";
				break;
			case '"':
				out += "&quot;";
				break;
			case "'":
				out += "&apos;";
				break;
			default:
				out += ch;
		}
	}
	return out;
}

/** Placeholder keys must be non-empty and consist of [A-Za-z0-9_] only. */
function isPlainKey(key: string): boolean {
	if (key.length === 0) {
		return false;
	}
	for (let i = 0; i < key.length; i++) {
		const c = key.charCodeAt(i);
		const ok =
			(c >= 65 && c <= 90) || // A-Z
			(c >= 97 && c <= 122) || // a-z
			(c >= 48 && c <= 57) || // 0-9
			c === 95; // _
		if (!ok) {
			return false;
		}
	}
	return true;
}

/**
 * Normalize line endings, XML-escape, then convert newlines to
 * `<text:line-break/>` (a literal newline inside `<text:p>` renders as a
 * space in ODF). Note: values used inside attributes (e.g. URLs) should
 * not contain newlines.
 */
function toOdfText(value: string): string {
	const normalized = value.split("\r\n").join("\n").split("\r").join("\n");
	return escapeXml(normalized).split("\n").join("<text:line-break/>");
}

/**
 * Replace every `${key}` in `xml` with the corresponding value from `data`.
 * Throws on malformed placeholders and on keys missing from `data`, so an
 * unresolved placeholder can never reach the output. Extra keys in `data`
 * are ignored.
 */
export function renderTemplate(
	xml: string,
	data: Record<string, string>,
): string {
	let out = "";
	let rest = xml;
	for (;;) {
		const start = rest.indexOf("${");
		if (start === -1) {
			out += rest;
			break;
		}
		out += rest.slice(0, start);
		const end = rest.indexOf("}", start + 2);
		if (end === -1) {
			throw new Error(
				`Malformed placeholder (missing "}"): ${rest.slice(start, start + 40)}`,
			);
		}
		const key = rest.slice(start + 2, end);
		if (!isPlainKey(key)) {
			throw new Error(`Malformed placeholder key: \${${key}}`);
		}
		if (!Object.hasOwn(data, key)) {
			throw new Error(`Missing value for placeholder \${${key}}`);
		}
		const value = data[key];
		if (typeof value !== "string") {
			throw new Error(`Value for \${${key}} must be a string`);
		}
		out += toOdfText(value);
		rest = rest.slice(end + 1);
	}
	return out;
}
