/**
 * Eta-based templating for ODF XML (https://eta.js.org/).
 * Templates use `<%= it.key %>` for escaped interpolation and `<% ... %>`
 * for control flow (e.g. looping over `it.bodyParagraphs`). Each tag must
 * be intact in the source XML; see src/templates/README.md.
 */

import { Eta } from 'eta';

/** Escape a value so it is safe in XML text nodes and attribute values. */
export function escapeXml(value: string): string {
	let out = '';
	for (const ch of value) {
		switch (ch) {
			case '&':
				out += '&amp;';
				break;
			case '<':
				out += '&lt;';
				break;
			case '>':
				out += '&gt;';
				break;
			case '"':
				out += '&quot;';
				break;
			case "'":
				out += '&apos;';
				break;
			default:
				out += ch;
		}
	}
	return out;
}

/**
 * Normalize line endings, XML-escape, then convert newlines to
 * `<text:line-break/>` (a literal newline inside `<text:p>` renders as a
 * space in ODF). Used as Eta's escape function for `<%= ... %>`.
 */
function toOdfText(value: unknown): string {
	if (value === undefined || value === null) {
		throw new Error('Cannot interpolate an undefined or null value');
	}
	const normalized = String(value).split('\r\n').join('\n').split('\r').join('\n');
	return escapeXml(normalized).split('\n').join('<text:line-break/>');
}

/** Values available to templates: strings plus the body paragraph list. */
export type TemplateData = Record<string, string | string[]>;

const eta = new Eta({
	autoEscape: true,
	escapeFunction: toOdfText,
	// Whitespace inside <text:p> is significant in ODF: never trim it.
	autoTrim: false,
	rmWhitespace: false,
	useWith: false,
	varName: 'it',
});

/**
 * Wrap the data so that reading a key it does not own throws instead of
 * yielding `undefined` (or an inherited property such as `constructor`).
 */
function strictData(data: TemplateData): TemplateData {
	return new Proxy(data, {
		get(target, prop, receiver) {
			if (typeof prop !== 'string' || Object.hasOwn(target, prop)) {
				return Reflect.get(target, prop, receiver);
			}
			throw new Error(`Missing value for placeholder "${prop}"`);
		},
	});
}

/**
 * Render `xml` with Eta, exposing `data` as `it`. Interpolated values are
 * XML-escaped and newlines become `<text:line-break/>`. Throws on malformed
 * template tags and on keys missing from `data`.
 */
export function renderTemplate(xml: string, data: TemplateData): string {
	return eta.renderString(xml, strictData(data));
}
