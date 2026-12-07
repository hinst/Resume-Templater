/**
 * Resume data lives in a YAML file (see examples/resume.example.yaml).
 * `parseResumeYaml` validates the structure and normalizes bullet text:
 * whitespace is collapsed and bare http(s) URLs become link segments,
 * so templates can render them as hyperlinks.
 */

import { parse } from 'yaml';
import { splitWords } from './string.js';

/** A run of plain text inside a bullet. */
export interface TextSegment {
	text: string;
}

/** A hyperlink inside a bullet (bare URL found in the source text). */
export interface LinkSegment {
	url: string;
	label: string;
}

export type Segment = TextSegment | LinkSegment;

/** A bullet with optional nested sub-bullets (max 3 levels, like the list style). */
export interface Bullet {
	segments: Segment[];
	items?: Bullet[];
}

export interface ExperienceEntry {
	period: string;
	company: string;
	role: string;
	stack: string;
	project?: string;
	responsibilities: Bullet[];
}

export interface EducationEntry {
	period: string;
	institution: string;
	degree: string;
}

export interface LanguageEntry {
	name: string;
	level: string;
}

export interface SkillSection {
	heading: string;
	items: Bullet[];
}

export interface ResumeData {
	language: string;
	firstName: string;
	lastName: string;
	headline: string;
	phone: string;
	email: string;
	city: string;
	country: string;
	workPermit?: string;
	linkedinUrl: string;
	githubUrl?: string;
	highlights: Bullet[];
	experience: ExperienceEntry[];
	education: EducationEntry[];
	languages: LanguageEntry[];
	skillSections: SkillSection[];
}

const MAX_BULLET_DEPTH = 3;

function fail(path: string, message: string): never {
	throw new Error(path === '' ? message : `${path}: ${message}`);
}

function asObject(value: unknown, path: string): Record<string, unknown> {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) {
		fail(path, 'expected a mapping');
	}
	return value as Record<string, unknown>;
}

function checkKeys(obj: Record<string, unknown>, allowed: string[], path: string): void {
	for (const key of Object.keys(obj)) {
		if (!allowed.includes(key)) {
			fail(path === '' ? key : `${path}.${key}`, 'unknown key');
		}
	}
}

function requireString(obj: Record<string, unknown>, key: string, path: string): string {
	const value = obj[key];
	const keyPath = path === '' ? key : `${path}.${key}`;
	if (typeof value !== 'string' || value.trim() === '') {
		fail(keyPath, 'expected a non-empty string');
	}
	return value;
}

function optionalString(
	obj: Record<string, unknown>,
	key: string,
	path: string,
): string | undefined {
	if (!Object.hasOwn(obj, key) || obj[key] === undefined || obj[key] === null) {
		return undefined;
	}
	return requireString(obj, key, path);
}

function requireArray(obj: Record<string, unknown>, key: string, path: string): unknown[] {
	const value = obj[key];
	const keyPath = path === '' ? key : `${path}.${key}`;
	if (!Array.isArray(value) || value.length === 0) {
		fail(keyPath, 'expected a non-empty list');
	}
	return value;
}

/** True if the word is a bare http(s) URL (becomes a hyperlink). */
function isHttpUrl(word: string): boolean {
	return word.startsWith('https://') || word.startsWith('http://');
}

/**
 * Split bullet text into plain-text and link segments. Words are joined
 * with single spaces (runs of whitespace collapse, as in job-file paragraphs);
 * a single space is kept between adjacent segments.
 */
export function linkify(text: string): Segment[] {
	const segments: Segment[] = [];
	let plain = '';
	const flushPlain = () => {
		if (plain !== '') {
			segments.push({ text: segments.length > 0 ? ` ${plain}` : plain });
			plain = '';
		}
	};
	for (const word of splitWords(text)) {
		if (isHttpUrl(word)) {
			if (plain !== '') {
				segments.push({ text: segments.length > 0 ? ` ${plain} ` : `${plain} ` });
				plain = '';
			} else if (segments.length > 0) {
				segments.push({ text: ' ' });
			}
			segments.push({ url: word, label: word });
		} else {
			plain = plain === '' ? word : `${plain} ${word}`;
		}
	}
	flushPlain();
	return segments;
}

/** Normalize a YAML bullet (string or `{text, items}` mapping) recursively. */
function parseBullet(value: unknown, path: string, depth: number): Bullet {
	if (typeof value === 'string') {
		if (value.trim() === '') {
			fail(path, 'expected a non-empty string');
		}
		return { segments: linkify(value) };
	}
	const obj = asObject(value, path);
	checkKeys(obj, ['text', 'items'], path);
	const bullet: Bullet = { segments: linkify(requireString(obj, 'text', path)) };
	if (Object.hasOwn(obj, 'items') && obj.items !== undefined && obj.items !== null) {
		if (depth >= MAX_BULLET_DEPTH) {
			fail(path, `bullets may nest at most ${MAX_BULLET_DEPTH} levels`);
		}
		bullet.items = parseBulletList(obj.items, `${path}.items`, depth + 1);
	}
	return bullet;
}

function parseBulletList(value: unknown, path: string, depth: number): Bullet[] {
	if (!Array.isArray(value) || value.length === 0) {
		fail(path, 'expected a non-empty list');
	}
	return value.map((item, i) => parseBullet(item, `${path}[${i}]`, depth));
}

const TOP_KEYS = [
	'language',
	'firstName',
	'lastName',
	'headline',
	'phone',
	'email',
	'city',
	'country',
	'workPermit',
	'linkedinUrl',
	'githubUrl',
	'highlights',
	'experience',
	'education',
	'languages',
	'skillSections',
];

/**
 * Parse and validate a resume YAML file. Throws with a key path
 * (e.g. `experience[0].period`) on malformed input.
 */
export function parseResumeYaml(text: string): ResumeData {
	let parsed: unknown;
	try {
		parsed = parse(text);
	} catch (err) {
		throw new Error(`Invalid YAML: ${(err as Error).message}`);
	}
	const obj = asObject(parsed, '');
	checkKeys(obj, TOP_KEYS, '');

	const language = requireString(obj, 'language', '');
	if (language !== 'en') {
		fail('language', `unsupported language "${language}" (only "en" has a resume template)`);
	}

	const data: ResumeData = {
		language,
		firstName: requireString(obj, 'firstName', ''),
		lastName: requireString(obj, 'lastName', ''),
		headline: requireString(obj, 'headline', ''),
		phone: requireString(obj, 'phone', ''),
		email: requireString(obj, 'email', ''),
		city: requireString(obj, 'city', ''),
		country: requireString(obj, 'country', ''),
		linkedinUrl: requireString(obj, 'linkedinUrl', ''),
		highlights: parseBulletList(requireArray(obj, 'highlights', ''), 'highlights', 1),
		experience: requireArray(obj, 'experience', '').map((value, i) => {
			const path = `experience[${i}]`;
			const entry = asObject(value, path);
			checkKeys(entry, ['period', 'company', 'role', 'stack', 'project', 'responsibilities'], path);
			const result: ExperienceEntry = {
				period: requireString(entry, 'period', path),
				company: requireString(entry, 'company', path),
				role: requireString(entry, 'role', path),
				stack: requireString(entry, 'stack', path),
				responsibilities: parseBulletList(
					requireArray(entry, 'responsibilities', path),
					`${path}.responsibilities`,
					1,
				),
			};
			const project = optionalString(entry, 'project', path);
			if (project !== undefined) {
				result.project = project;
			}
			return result;
		}),
		education: requireArray(obj, 'education', '').map((value, i) => {
			const path = `education[${i}]`;
			const entry = asObject(value, path);
			checkKeys(entry, ['period', 'institution', 'degree'], path);
			return {
				period: requireString(entry, 'period', path),
				institution: requireString(entry, 'institution', path),
				degree: requireString(entry, 'degree', path),
			};
		}),
		languages: requireArray(obj, 'languages', '').map((value, i) => {
			const path = `languages[${i}]`;
			const entry = asObject(value, path);
			checkKeys(entry, ['name', 'level'], path);
			return {
				name: requireString(entry, 'name', path),
				level: requireString(entry, 'level', path),
			};
		}),
		skillSections: requireArray(obj, 'skillSections', '').map((value, i) => {
			const path = `skillSections[${i}]`;
			const section = asObject(value, path);
			checkKeys(section, ['heading', 'items'], path);
			return {
				heading: requireString(section, 'heading', path),
				items: parseBulletList(requireArray(section, 'items', path), `${path}.items`, 1),
			};
		}),
	};
	const workPermit = optionalString(obj, 'workPermit', '');
	if (workPermit !== undefined) {
		data.workPermit = workPermit;
	}
	const githubUrl = optionalString(obj, 'githubUrl', '');
	if (githubUrl !== undefined) {
		data.githubUrl = githubUrl;
	}
	return data;
}
