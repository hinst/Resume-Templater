import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { linkify, parseResumeYaml } from './resumeData.js';

/** Minimal valid resume YAML (single-entry lists). */
const MINIMAL = [
	'language: en',
	'firstName: Erika',
	'lastName: Mustermann',
	'headline: Software Developer',
	'phone: "+49 30 1234567"',
	'email: erika@example.com',
	'city: Berlin',
	'country: Germany',
	'linkedinUrl: https://www.linkedin.com/in/erika',
	'highlights:',
	'  - One highlight',
	'experience:',
	'  - period: 2020 – present',
	'    company: Acme GmbH',
	'    role: Developer',
	'    responsibilities:',
	'      - Doing things',
	'education:',
	'  - period: 2008 – 2012',
	'    institution: TU Berlin',
	'    degree: Computer Science',
	'languages:',
	'  - name: English',
	'    level: Fluent',
	'skillSections:',
	'  - heading: Skills',
	'    items:',
	'      - Java',
].join('\n');

/** True if the thrown error message contains the given text. */
function messageContains(text: string) {
	return (err: unknown) => (err as Error).message.includes(text);
}

test('parseResumeYaml accepts a metadata path in both languages and rejects invalid paths', () => {
	for (const language of ['en', 'de']) {
		const yaml = MINIMAL.replace('language: en', `language: ${language}`);
		const data = parseResumeYaml(`${yaml}\npdfMetadataFile: my notes.txt`);
		assert.equal(data.pdfMetadataFile, 'my notes.txt');
	}
	for (const value of ['42', '"  "']) {
		assert.throws(
			() => parseResumeYaml(`${MINIMAL}\npdfMetadataFile: ${value}`),
			messageContains('pdfMetadataFile'),
		);
	}
});

test('parseResumeYaml parses a minimal resume', () => {
	const data = parseResumeYaml(MINIMAL);
	assert.equal(data.language, 'en');
	assert.equal(data.firstName, 'Erika');
	assert.equal(data.headline, 'Software Developer');
	assert.deepEqual(data.highlights, [{ segments: [{ text: 'One highlight' }] }]);
	assert.equal(data.experience.length, 1);
	assert.equal(data.experience[0]?.company, 'Acme GmbH');
	assert.equal(data.experience[0]?.project, undefined);
	assert.deepEqual(data.experience[0]?.responsibilities, [
		{ segments: [{ text: 'Doing things' }] },
	]);
	assert.deepEqual(data.education, [
		{ period: '2008 – 2012', institution: 'TU Berlin', degree: 'Computer Science' },
	]);
	assert.deepEqual(data.languages, [{ name: 'English', level: 'Fluent' }]);
	assert.deepEqual(data.skillSections, [
		{ heading: 'Skills', items: [{ segments: [{ text: 'Java' }] }] },
	]);
	assert.equal(data.workPermit, undefined);
	assert.equal(data.githubUrl, undefined);
	assert.equal(data.photo, undefined);
});

test('parseResumeYaml keeps optional keys when present', () => {
	const data = parseResumeYaml(
		`${MINIMAL}\nworkPermit: Permanent residence\ngithubUrl: https://github.com/erika\n`,
	);
	assert.equal(data.workPermit, 'Permanent residence');
	assert.equal(data.githubUrl, 'https://github.com/erika');
});

test('parseResumeYaml keeps the photo for German resumes', () => {
	const data = parseResumeYaml(
		`${MINIMAL.replace('language: en', 'language: de')}\nphoto: photo.jpg\n`,
	);
	assert.equal(data.photo, 'photo.jpg');
});

test('parseResumeYaml rejects the photo for English resumes', () => {
	assert.throws(
		() => parseResumeYaml(`${MINIMAL}\nphoto: photo.jpg\n`),
		messageContains('photo: not supported for English resumes'),
	);
});

test('parseResumeYaml parses nested bullets and optional project', () => {
	const yaml = MINIMAL.replace(
		'    responsibilities:\n      - Doing things',
		'    project: Monitoring system\n    responsibilities:\n      - Doing things',
	).replace(
		'    items:\n      - Java',
		'    items:\n      - text: Databases\n        items:\n          - "Relational: PostgreSQL"',
	);
	const data = parseResumeYaml(yaml);
	assert.equal(data.experience[0]?.project, 'Monitoring system');
	assert.deepEqual(data.skillSections[0]?.items, [
		{
			segments: [{ text: 'Databases' }],
			items: [{ segments: [{ text: 'Relational: PostgreSQL' }] }],
		},
	]);
});

test('parseResumeYaml accepts experience entries without a company', () => {
	const data = parseResumeYaml(MINIMAL.replace('    company: Acme GmbH\n', ''));
	assert.equal(data.experience[0]?.company, undefined);
	assert.equal(data.experience[0]?.role, 'Developer');
});

test('parseResumeYaml rejects unknown keys with a key path', () => {
	assert.throws(
		() => parseResumeYaml(`${MINIMAL}\nfoo: bar\n`),
		messageContains('foo: unknown key'),
	);
	assert.throws(
		() => parseResumeYaml(MINIMAL.replace('company: Acme GmbH', 'comapny: Acme GmbH')),
		messageContains('experience[0].comapny: unknown key'),
	);
});

test('parseResumeYaml rejects missing required keys with a key path', () => {
	assert.throws(
		() => parseResumeYaml(MINIMAL.replace('email: erika@example.com\n', '')),
		messageContains('email: expected a non-empty string'),
	);
	assert.throws(
		() => parseResumeYaml(MINIMAL.replace('    role: Developer\n', '')),
		messageContains('experience[0].role: expected a non-empty string'),
	);
});

test('parseResumeYaml rejects empty lists and empty strings', () => {
	assert.throws(
		() => parseResumeYaml(MINIMAL.replace('highlights:\n  - One highlight', 'highlights: []')),
		messageContains('highlights: expected a non-empty list'),
	);
	assert.throws(
		() => parseResumeYaml(MINIMAL.replace('firstName: Erika', 'firstName: ""')),
		messageContains('firstName: expected a non-empty string'),
	);
});

test('parseResumeYaml accepts German resumes', () => {
	const data = parseResumeYaml(MINIMAL.replace('language: en', 'language: de'));
	assert.equal(data.language, 'de');
});

test('parseResumeYaml rejects unsupported languages', () => {
	assert.throws(
		() => parseResumeYaml(MINIMAL.replace('language: en', 'language: fr')),
		messageContains('unsupported language "fr"'),
	);
});

test('parseResumeYaml rejects bullets nested deeper than 3 levels', () => {
	const yaml = MINIMAL.replace(
		'    items:\n      - Java',
		[
			'    items:',
			'      - text: L1',
			'        items:',
			'          - text: L2',
			'            items:',
			'              - text: L3',
			'                items:',
			'                  - L4',
		].join('\n'),
	);
	assert.throws(() => parseResumeYaml(yaml), messageContains('at most 3 levels'));
});

test('parseResumeYaml rejects non-mapping input and invalid YAML', () => {
	assert.throws(() => parseResumeYaml('- just\n- a list\n'), messageContains('expected a mapping'));
	assert.throws(() => parseResumeYaml('a: [unclosed'), messageContains('Invalid YAML'));
});

test('linkify returns plain text as a single segment', () => {
	assert.deepEqual(linkify('Hello  world\tfoo'), [{ text: 'Hello world foo' }]);
});

test('linkify turns bare http(s) URLs into link segments', () => {
	assert.deepEqual(linkify('Profile: https://leetcode.com/u/erika'), [
		{ text: 'Profile: ' },
		{ url: 'https://leetcode.com/u/erika', label: 'https://leetcode.com/u/erika' },
	]);
	assert.deepEqual(linkify('http://x.dev'), [{ url: 'http://x.dev', label: 'http://x.dev' }]);
});

test('linkify keeps single spaces between segments', () => {
	assert.deepEqual(linkify('See https://x.dev for details'), [
		{ text: 'See ' },
		{ url: 'https://x.dev', label: 'https://x.dev' },
		{ text: ' for details' },
	]);
	assert.deepEqual(linkify('https://a.dev https://b.dev'), [
		{ url: 'https://a.dev', label: 'https://a.dev' },
		{ text: ' ' },
		{ url: 'https://b.dev', label: 'https://b.dev' },
	]);
});

test('linkify excludes punctuation wrapping a URL', () => {
	assert.deepEqual(linkify('200+ Aufgaben gelöst (https://leetcode.com/u/hinst)'), [
		{ text: '200+ Aufgaben gelöst (' },
		{ url: 'https://leetcode.com/u/hinst', label: 'https://leetcode.com/u/hinst' },
		{ text: ')' },
	]);
	assert.deepEqual(linkify('See https://x.dev, then https://y.dev.'), [
		{ text: 'See ' },
		{ url: 'https://x.dev', label: 'https://x.dev' },
		{ text: ', then ' },
		{ url: 'https://y.dev', label: 'https://y.dev' },
		{ text: '.' },
	]);
	assert.deepEqual(linkify('[https://x.dev] and <https://y.dev>'), [
		{ text: '[' },
		{ url: 'https://x.dev', label: 'https://x.dev' },
		{ text: '] and <' },
		{ url: 'https://y.dev', label: 'https://y.dev' },
		{ text: '>' },
	]);
});

test('linkify keeps closing parens that balance openers inside the URL', () => {
	assert.deepEqual(linkify('https://en.wikipedia.org/wiki/Foo_(bar)'), [
		{
			url: 'https://en.wikipedia.org/wiki/Foo_(bar)',
			label: 'https://en.wikipedia.org/wiki/Foo_(bar)',
		},
	]);
	assert.deepEqual(linkify('(see https://en.wikipedia.org/wiki/Foo_(bar))'), [
		{ text: '(see ' },
		{
			url: 'https://en.wikipedia.org/wiki/Foo_(bar)',
			label: 'https://en.wikipedia.org/wiki/Foo_(bar)',
		},
		{ text: ')' },
	]);
});

test('linkify does not treat non-URL words as links', () => {
	assert.deepEqual(linkify('mailto:x@y.dev https:/broken ftp://x.dev'), [
		{ text: 'mailto:x@y.dev https:/broken ftp://x.dev' },
	]);
});
