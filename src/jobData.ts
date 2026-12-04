/**
 * Target-job data lives in a plain-text file with a SKILL.md-style header:
 * `---`-fenced `key: value` lines on top, TXT body below (markdown in name
 * only — no markdown syntax is interpreted). Blank-line separated body
 * paragraphs become `bodyParagraph1` … `bodyParagraphN`.
 * An optional `language: de|en` header key selects the template.
 */

const KEY_RE = /^[A-Za-z0-9_]+$/;

/** Strip one pair of matching surrounding quotes, if present. */
function stripQuotes(value: string): string {
	if (
		value.length >= 2 &&
		((value.startsWith('"') && value.endsWith('"')) ||
			(value.startsWith("'") && value.endsWith("'")))
	) {
		return value.slice(1, -1);
	}
	return value;
}

/**
 * Parse a job text file into a flat string-to-string record.
 * Throws on malformed headers, duplicate keys, `bodyParagraph*` keys in the
 * header (those come from the body), and an invalid `language` value.
 */
export function parseJobText(text: string): Record<string, string> {
	const normalized = text.split("\r\n").join("\n").split("\r").join("\n");
	const lines = normalized.split("\n");
	if (lines[0]?.trim() !== "---") {
		throw new Error('Job file must start with a "---" header fence');
	}
	let end = -1;
	for (let i = 1; i < lines.length; i++) {
		if (lines[i]?.trim() === "---") {
			end = i;
			break;
		}
	}
	if (end === -1) {
		throw new Error('Job file header is missing its closing "---" fence');
	}

	const data: Record<string, string> = {};
	for (let i = 1; i < end; i++) {
		const line = (lines[i] as string).trim();
		if (line === "") {
			continue;
		}
		const colon = line.indexOf(":");
		if (colon === -1) {
			throw new Error(`Malformed header line (expected "key: value"): ${line}`);
		}
		const key = line.slice(0, colon).trim();
		if (!KEY_RE.test(key)) {
			throw new Error(`Malformed header key: ${key}`);
		}
		if (/^bodyParagraph\d+$/.test(key)) {
			throw new Error(`"${key}" must come from the file body, not the header`);
		}
		if (Object.hasOwn(data, key)) {
			throw new Error(`Duplicate header key: ${key}`);
		}
		data[key] = stripQuotes(line.slice(colon + 1).trim());
	}

	const body = lines.slice(end + 1).join("\n");
	const paragraphs = body
		.split(/\n[ \t]*\n/)
		.map((p) => p.split(/\s+/).filter(Boolean).join(" "))
		.filter((p) => p !== "");
	paragraphs.forEach((p, i) => {
		data[`bodyParagraph${i + 1}`] = p;
	});

	if (
		Object.hasOwn(data, "language") &&
		data.language !== "de" &&
		data.language !== "en"
	) {
		throw new Error(
			`Invalid language "${data.language}" (expected "de" or "en")`,
		);
	}
	return data;
}
