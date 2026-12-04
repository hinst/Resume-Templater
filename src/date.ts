/**
 * Letter-date formatting. The date placeholder is always filled with the
 * current date ("now"), formatted for the selected template language.
 */

const LOCALES: Record<string, string> = {
	de: 'de-DE',
	en: 'en-GB',
};

/**
 * Format a date for a cover letter, e.g. "1. Januar 2026" (de) or
 * "1 January 2026" (en). Throws on unsupported languages.
 */
export function formatLetterDate(date: Date, language: string): string {
	const locale = LOCALES[language];
	if (locale === undefined) {
		throw new Error(`Unsupported language "${language}" (expected "de" or "en")`);
	}
	return new Intl.DateTimeFormat(locale, {
		day: 'numeric',
		month: 'long',
		year: 'numeric',
	}).format(date);
}
