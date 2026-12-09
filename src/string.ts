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

/** True if the character is an ASCII letter. */
export function isAsciiLetter(char: string): boolean {
	return char.length === 1 && ((char >= 'A' && char <= 'Z') || (char >= 'a' && char <= 'z'));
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

/** True if the word is a bare http(s) URL. */
export function isHttpUrl(word: string): boolean {
	return word.startsWith('https://') || word.startsWith('http://');
}

/** Punctuation that may precede a bare URL in prose, e.g. `(https://x.dev)`. */
const URL_OPENERS = '([{<"\'';
/** Punctuation that may follow a bare URL in prose, e.g. `https://x.dev.` */
const URL_CLOSERS = ')]}>"\',.;:!?';

/**
 * Split a word into leading punctuation, core, and trailing punctuation.
 * A trailing `)` or `]` stays in the core when it balances an opener inside
 * the URL itself (e.g. `https://en.wikipedia.org/wiki/Foo_(bar)`).
 */
export function splitUrlWrapping(word: string): { prefix: string; core: string } {
	let start = 0;
	let end = word.length;
	while (start < end && URL_OPENERS.includes(word.charAt(start))) {
		start++;
	}
	while (end > start && URL_CLOSERS.includes(word.charAt(end - 1))) {
		const closer = word.charAt(end - 1);
		if (closer === ')' || closer === ']') {
			const opener = closer === ')' ? '(' : '[';
			const core = word.slice(start, end - 1);
			if (core.split(opener).length > core.split(closer).length) {
				break;
			}
		}
		end--;
	}
	return { prefix: word.slice(0, start), core: word.slice(start, end) };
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
