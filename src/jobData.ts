/**
 * Target-job data lives in a plain-text file with a SKILL.md-style header:
 * `---`-fenced `key: value` lines on top, plain-text body below. Blank-line
 * separated body paragraphs become the `bodyParagraphs` array (templates
 * loop over it), with whitespace inside each paragraph collapsed to single
 * spaces. A blank line is one containing only spaces and tabs (or nothing).
 * A required `language: de|en` header key selects the template.
 */

import { isBlankLine, isDigit, normalizeNewlines, splitWords, stripQuotes } from './string.js';

const BODY_PARAGRAPH_PREFIX = 'bodyParagraph';

/** Parsed job file: header key/value fields plus the body paragraphs. */
export interface JobData {
	fields: Record<string, string>;
	bodyParagraphs: string[];
}

/** Header keys must be non-empty and contain only letters, digits, and underscores. */
function isValidKey(key: string): boolean {
	if (key.length === 0) {
		return false;
	}
	for (const char of key) {
		const isLetter = (char >= 'A' && char <= 'Z') || (char >= 'a' && char <= 'z');
		if (!isLetter && !isDigit(char) && char !== '_') {
			return false;
		}
	}
	return true;
}

/** True for keys like `bodyParagraph1`, `bodyParagraph42`, … */
function isBodyParagraphKey(key: string): boolean {
	if (!key.startsWith(BODY_PARAGRAPH_PREFIX) || key.length === BODY_PARAGRAPH_PREFIX.length) {
		return false;
	}
	for (const char of key.slice(BODY_PARAGRAPH_PREFIX.length)) {
		if (!isDigit(char)) {
			return false;
		}
	}
	return true;
}

/**
 * Parse a job text file into header fields and a body paragraph list.
 * Throws on malformed headers, duplicate keys, header `bodyParagraph*` keys,
 * and missing or invalid `language` values.
 */
export function parseJobText(text: string): JobData {
	const lines = normalizeNewlines(text).split('\n');
	if (lines[0]?.trim() !== '---') {
		throw new Error('Job file must start with a "---" header fence');
	}
	let end = -1;
	for (let i = 1; i < lines.length; i++) {
		if (lines[i]?.trim() === '---') {
			end = i;
			break;
		}
	}
	if (end === -1) {
		throw new Error('Job file header is missing its closing "---" fence');
	}

	const fields: Record<string, string> = {};
	for (let i = 1; i < end; i++) {
		const line = (lines[i] as string).trim();
		if (line === '') {
			continue;
		}
		const colon = line.indexOf(':');
		if (colon === -1) {
			throw new Error(`Malformed header line (expected "key: value"): ${line}`);
		}
		const key = line.slice(0, colon).trim();
		if (!isValidKey(key)) {
			throw new Error(`Malformed header key: ${key}`);
		}
		if (isBodyParagraphKey(key) || key === 'bodyParagraphs') {
			throw new Error(`"${key}" must come from the file body, not the header`);
		}
		if (Object.hasOwn(fields, key)) {
			throw new Error(`Duplicate header key: ${key}`);
		}
		fields[key] = stripQuotes(line.slice(colon + 1).trim());
	}

	const bodyParagraphs: string[] = [];
	const words: string[] = [];
	const flushParagraph = () => {
		if (words.length > 0) {
			bodyParagraphs.push(words.join(' '));
			words.length = 0;
		}
	};
	for (let i = end + 1; i < lines.length; i++) {
		const line = lines[i] as string;
		if (isBlankLine(line)) {
			flushParagraph();
		} else {
			words.push(...splitWords(line));
		}
	}
	flushParagraph();

	if (!Object.hasOwn(fields, 'language')) {
		throw new Error('Missing required header key "language" (expected "de" or "en")');
	}
	if (fields.language !== 'de' && fields.language !== 'en') {
		throw new Error(`Invalid language "${fields.language}" (expected "de" or "en")`);
	}
	return { fields, bodyParagraphs };
}
