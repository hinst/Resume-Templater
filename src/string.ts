/**
 * General-purpose string helpers.
 */

/** Normalize CRLF and lone CR line endings to LF. */
export function normalizeNewlines(text: string): string {
	return text.split('\r\n').join('\n').split('\r').join('\n');
}

/** True if the character is an ASCII space or tab only. */
export function isSpaceOrTab(char: string): boolean {
	return char === ' ' || char === '\t';
}

/** True if the character is any Unicode whitespace. */
export function isWhitespace(char: string): boolean {
	return char.trim() === '';
}

/** True if the character is an ASCII digit. */
export function isDigit(char: string): boolean {
	return char.length === 1 && char >= '0' && char <= '9';
}

/** True if the line contains only spaces and tabs (or is empty). */
export function isBlankLine(line: string): boolean {
	for (const char of line) {
		if (!isSpaceOrTab(char)) {
			return false;
		}
	}
	return true;
}

/** Split a string into whitespace-delimited words (collapsing runs of whitespace). */
export function splitWords(text: string): string[] {
	const words: string[] = [];
	let word = '';
	for (const char of text) {
		if (isWhitespace(char)) {
			if (word !== '') {
				words.push(word);
				word = '';
			}
		} else {
			word += char;
		}
	}
	if (word !== '') {
		words.push(word);
	}
	return words;
}

/** Strip one pair of matching surrounding quotes, if present. */
export function stripQuotes(value: string): string {
	if (
		value.length >= 2 &&
		((value.startsWith('"') && value.endsWith('"')) ||
			(value.startsWith("'") && value.endsWith("'")))
	) {
		return value.slice(1, -1);
	}
	return value;
}
