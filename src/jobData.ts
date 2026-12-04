/**
 * Target-job data lives in a plain-text file with a SKILL.md-style header:
 * `---`-fenced `key: value` lines on top, plain-text body below. Blank-line
 * separated body paragraphs become `bodyParagraph1` … `bodyParagraphN`,
 * with whitespace inside each paragraph collapsed to single spaces.
 * A blank line is one containing only spaces and tabs (or nothing).
 * A required `language: de|en` header key selects the template.
 */

import { isBlankLine, isDigit, normalizeNewlines, splitWords, stripQuotes } from './string.js';

const BODY_PARAGRAPH_PREFIX = 'bodyParagraph';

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
 * Parse a job text file into a flat string-to-string record.
 * Throws on malformed headers, duplicate keys, header `bodyParagraph*` keys,
 * and missing or invalid `language` values.
 */
export function parseJobText(text: string): Record<string, string> {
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

	const data: Record<string, string> = {};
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
		if (isBodyParagraphKey(key)) {
			throw new Error(`"${key}" must come from the file body, not the header`);
		}
		if (Object.hasOwn(data, key)) {
			throw new Error(`Duplicate header key: ${key}`);
		}
		data[key] = stripQuotes(line.slice(colon + 1).trim());
	}

	const words: string[] = [];
	let paragraphIndex = 0;
	const flushParagraph = () => {
		if (words.length > 0) {
			paragraphIndex++;
			data[`${BODY_PARAGRAPH_PREFIX}${paragraphIndex}`] = words.join(' ');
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

	if (!Object.hasOwn(data, 'language')) {
		throw new Error('Missing required header key "language" (expected "de" or "en")');
	}
	if (data.language !== 'de' && data.language !== 'en') {
		throw new Error(`Invalid language "${data.language}" (expected "de" or "en")`);
	}
	return data;
}
