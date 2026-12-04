import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { parseJobText } from './jobData.js';

test('parseJobText reads header fields and body paragraphs', () => {
	const data = parseJobText(
		[
			'---',
			'language: en',
			'companyName: Acme GmbH',
			'jobTitle: Senior Software Engineer',
			'---',
			'',
			'First paragraph.',
			'',
			'Second paragraph.',
			'',
		].join('\n'),
	);
	assert.deepEqual(data, {
		fields: {
			language: 'en',
			companyName: 'Acme GmbH',
			jobTitle: 'Senior Software Engineer',
		},
		bodyParagraphs: ['First paragraph.', 'Second paragraph.'],
	});
});

test('parseJobText joins hard-wrapped lines within a paragraph', () => {
	const data = parseJobText('---\nlanguage: en\nkey: value\n---\n\none\ntwo\nthree\n\n\nfour\n');
	assert.deepEqual(data.bodyParagraphs, ['one two three', 'four']);
});

test('parseJobText strips matching surrounding quotes and keeps colons in values', () => {
	const data = parseJobText(
		`---\nlanguage: en\na: "hello: world"\nb: 'quoted'\nc: "unbalanced\nd: plain: value\n---\n`,
	);
	assert.equal(data.fields.a, 'hello: world');
	assert.equal(data.fields.b, 'quoted');
	assert.equal(data.fields.c, '"unbalanced');
	assert.equal(data.fields.d, 'plain: value');
});

test('parseJobText handles CRLF and empty body', () => {
	const data = parseJobText('---\r\nlanguage: en\r\nkey: value\r\n---\r\n');
	assert.deepEqual(data, { fields: { language: 'en', key: 'value' }, bodyParagraphs: [] });
});

test('parseJobText accepts language de and en', () => {
	assert.equal(parseJobText('---\nlanguage: de\n---\n').fields.language, 'de');
	assert.equal(parseJobText('---\nlanguage: en\n---\n').fields.language, 'en');
});

test('parseJobText rejects invalid language', () => {
	assert.throws(() => parseJobText('---\nlanguage: fr\n---\n'), /Invalid language/);
});

test('parseJobText requires a language header key', () => {
	assert.throws(
		() => parseJobText('---\nkey: value\n---\n'),
		(err) => err instanceof Error && err.message.includes('Missing required header key'),
	);
});

test('parseJobText requires an opening fence', () => {
	assert.throws(() => parseJobText('key: value\n---\n'), /must start with a "---" header fence/);
});

test('parseJobText requires a closing fence', () => {
	assert.throws(() => parseJobText('---\nkey: value\n'), /missing its closing "---" fence/);
});

test('parseJobText rejects malformed header lines and keys', () => {
	assert.throws(() => parseJobText('---\nno colon here\n---\n'), /Malformed header line/);
	assert.throws(() => parseJobText('---\nbad-key: value\n---\n'), /Malformed header key/);
});

test('parseJobText rejects duplicate header keys', () => {
	assert.throws(() => parseJobText('---\na: 1\na: 2\n---\n'), /Duplicate header key: a/);
});

test('parseJobText rejects a date header key (date is auto-generated)', () => {
	assert.throws(
		() => parseJobText('---\nlanguage: en\ndate: 1 January 2026\n---\n'),
		(err) => err instanceof Error && err.message.includes('"date" is generated automatically'),
	);
});

test('parseJobText rejects bodyParagraph keys in the header', () => {
	assert.throws(
		() => parseJobText('---\nbodyParagraph1: text\n---\n'),
		/must come from the file body/,
	);
	assert.throws(
		() => parseJobText('---\nbodyParagraphs: text\n---\n'),
		/must come from the file body/,
	);
});
