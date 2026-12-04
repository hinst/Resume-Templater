import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { formatLetterDate } from './date.js';

test('formatLetterDate formats German dates with a trailing dot on the day', () => {
	assert.equal(formatLetterDate(new Date(2026, 0, 1), 'de'), '1. Januar 2026');
	assert.equal(formatLetterDate(new Date(2026, 11, 4), 'de'), '4. Dezember 2026');
});

test('formatLetterDate formats English dates as day month year', () => {
	assert.equal(formatLetterDate(new Date(2026, 0, 1), 'en'), '1 January 2026');
	assert.equal(formatLetterDate(new Date(2026, 11, 4), 'en'), '4 December 2026');
});

test('formatLetterDate throws on unsupported languages', () => {
	assert.throws(
		() => formatLetterDate(new Date(2026, 0, 1), 'fr'),
		(err) => err instanceof Error && err.message.includes('Unsupported language "fr"'),
	);
});
