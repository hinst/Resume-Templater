/**
 * Resume data lives in a YAML file (see examples/resume.example.yaml).
 * `parseResumeYaml` validates the structure; bullet text is normalized
 * by `linkify`.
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
	/** Photo file path (JPEG or PNG), relative to the YAML file or absolute. */
	photo?: string;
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

function keyPath(path: string, key: string): string {
	return path === '' ? key : `${path}.${key}`;
}

function hasValue(obj: Record<string, unknown>, key: string): boolean {
	return Object.hasOwn(obj, key) && obj[key] !== undefined && obj[key] !== null;
}

function asString(value: unknown, path: string): string {
	if (typeof value !== 'string' || value.trim() === '') {
		fail(path, 'expected a non-empty string');
	}
	return value;
}

function asArray(value: unknown, path: string): unknown[] {
	if (!Array.isArray(value) || value.length === 0) {
		fail(path, 'expected a non-empty list');
	}
	return value;
}

function checkKeys(obj: Record<string, unknown>, allowed: string[], path: string): void {
	for (const key of Object.keys(obj)) {
		if (!allowed.includes(key)) {
			fail(keyPath(path, key), 'unknown key');
		}
	}
}

function requireString(obj: Record<string, unknown>, key: string, path: string): string {
	return asString(obj[key], keyPath(path, key));
}

function optionalString(
	obj: Record<string, unknown>,
	key: string,
	path: string,
): string | undefined {
	return hasValue(obj, key) ? requireString(obj, key, path) : undefined;
}

function requireArray(obj: Record<string, unknown>, key: string, path: string): unknown[] {
	return asArray(obj[key], keyPath(path, key));
}

/** True if the word is a bare http(s) URL. */
function isHttpUrl(word: string): boolean {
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
function splitUrlWrapping(word: string): { prefix: string; core: string } {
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

/**
 * Split bullet text into plain-text and link segments. Words are joined
 * with single spaces (runs of whitespace collapse, as in job-file paragraphs).
 * Bare http(s) URLs become links; punctuation wrapping them (parentheses,
 * quotes, trailing commas/periods, ...) stays plain text.
 */
export function linkify(text: string): Segment[] {
	const normalized = splitWords(text).join(' ');
	const segments: Segment[] = [];
	let plainStart = 0;
	let pos = 0;
	while (pos < normalized.length) {
		const space = normalized.indexOf(' ', pos);
		const wordEnd = space === -1 ? normalized.length : space;
		const { prefix, core } = splitUrlWrapping(normalized.slice(pos, wordEnd));
		if (isHttpUrl(core)) {
			const urlStart = pos + prefix.length;
			if (urlStart > plainStart) {
				segments.push({ text: normalized.slice(plainStart, urlStart) });
			}
			segments.push({ url: core, label: core });
			plainStart = urlStart + core.length;
		}
		pos = wordEnd + 1;
	}
	if (plainStart < normalized.length) {
		segments.push({ text: normalized.slice(plainStart) });
	}
	return segments;
}

/** Normalize a YAML bullet (string or `{text, items}` mapping) recursively. */
function parseBullet(value: unknown, path: string, depth: number): Bullet {
	if (typeof value === 'string') {
		return { segments: linkify(asString(value, path)) };
	}
	const obj = asObject(value, path);
	checkKeys(obj, ['text', 'items'], path);
	const bullet: Bullet = { segments: linkify(requireString(obj, 'text', path)) };
	if (hasValue(obj, 'items')) {
		if (depth >= MAX_BULLET_DEPTH) {
			fail(path, `bullets may nest at most ${MAX_BULLET_DEPTH} levels`);
		}
		bullet.items = parseBulletList(obj.items, `${path}.items`, depth + 1);
	}
	return bullet;
}

function parseBulletList(value: unknown, path: string, depth: number): Bullet[] {
	return asArray(value, path).map((item, i) => parseBullet(item, `${path}[${i}]`, depth));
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
	'photo',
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
	if (language !== 'de' && language !== 'en') {
		fail(
			'language',
			`unsupported language "${language}" (resume templates exist for "de" and "en")`,
		);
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
			checkKeys(entry, ['period', 'company', 'role', 'project', 'responsibilities'], path);
			const result: ExperienceEntry = {
				period: requireString(entry, 'period', path),
				company: requireString(entry, 'company', path),
				role: requireString(entry, 'role', path),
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
	const photo = optionalString(obj, 'photo', '');
	if (photo !== undefined) {
		data.photo = photo;
	}
	return data;
}
