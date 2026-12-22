#!/usr/bin/env node

import { readFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { formatLetterDate } from './date.js';
import { readImage } from './image.js';
import { type JobData, parseJobText } from './jobData.js';
import { convertOdtToPdf, countPdfPages, findLibreOffice } from './libreoffice.js';
import { packOdt, type XmlTransform } from './odt.js';
import { parseResumeYaml } from './resumeData.js';
import {
	escapeXml,
	type LocalizedString,
	renderTemplate,
	type TemplateData,
} from './xmlTemplate.js';

type PersonalData = Record<string, string | LocalizedString>;

// Photo frame on resume page 1: fits a 1.5146in square whose right edge sits
// on the right page margin (8.2681in page width - 0.7874in margin), below the
// name/headline. Non-square photos scale to fit the box, staying right-aligned.
const PHOTO_BOX_IN = 1.5146;
const PHOTO_RIGHT_IN = 7.4807;
const PHOTO_TOP_IN = 1.6075;

/** Round inches to 4 decimals, as LibreOffice writes them. */
function inches(value: number): string {
	return `${Math.round(value * 10000) / 10000}in`;
}

/**
 * Load the optional resume photo (path relative to the YAML file), detect
 * its format/dimensions and return the template values plus the binary
 * package entry (`Pictures/photo.<ext>`).
 */
function loadPhoto(
	resumeFile: string,
	photoPath: string,
): { photo: Record<string, string>; extraFiles: Record<string, Buffer> } {
	const photoFile = resolve(dirname(resumeFile), photoPath);
	let bytes: Buffer;
	let info: ReturnType<typeof readImage>;
	try {
		bytes = readFileSync(photoFile);
		info = readImage(bytes);
	} catch (err) {
		throw new Error(`${resumeFile}: photo (${photoFile}): ${(err as Error).message}`);
	}
	const scale = Math.min(PHOTO_BOX_IN / info.width, PHOTO_BOX_IN / info.height);
	const width = info.width * scale;
	const height = info.height * scale;
	const href = `Pictures/photo.${info.extension}`;
	console.log(`Embedding photo ${photoFile} (${info.width}\u00d7${info.height} px)`);
	return {
		photo: {
			href,
			mimeType: info.mimeType,
			x: inches(PHOTO_RIGHT_IN - width),
			y: inches(PHOTO_TOP_IN),
			width: inches(width),
			height: inches(height),
		},
		extraFiles: { [href]: bytes },
	};
}

function loadSubject(resumeFile: string, path: string): string {
	const file = resolve(dirname(resumeFile), path);
	try {
		const text = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(file));
		for (const ch of text) {
			if ((ch < ' ' && !'\t\r\n'.includes(ch)) || ch === '\ufffe' || ch === '\uffff') {
				throw new Error('Text contains a character invalid in XML');
			}
		}
		// Metadata needs literal newlines, unlike the page template's <text:line-break/>.
		return escapeXml(text);
	} catch (err) {
		throw new Error(`${resumeFile}: pdfMetadataFile (${file}): ${(err as Error).message}`);
	}
}

/** Load and validate a personal-data JSON file. */
function loadData(file: string): PersonalData {
	const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
	if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
		throw new Error(`Data file must be a JSON object: ${file}`);
	}
	const data: PersonalData = {};
	for (const [key, value] of Object.entries(parsed)) {
		if (typeof value === 'string') {
			data[key] = value;
		} else if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
			const localized: LocalizedString = {};
			for (const [lang, text] of Object.entries(value)) {
				if (typeof text !== 'string') {
					throw new Error(`Value for "${key}.${lang}" must be a string in ${file}`);
				}
				localized[lang] = text;
			}
			data[key] = localized;
		} else {
			throw new Error(`Value for "${key}" must be a string or an object of strings in ${file}`);
		}
	}
	return data;
}

const USAGE =
	'Usage: resume-templater <personal.json> <job.txt> [-o <output.odt>]\n' +
	'       resume-templater resume <resume.yaml> [-o <output.odt>]\n' +
	'  -o, --output  Output .odt file path.\n' +
	'                Defaults to output/<template-name>.odt in the current directory.';

function parseCliArgs() {
	try {
		return parseArgs({
			allowPositionals: true,
			options: {
				help: { type: 'boolean', short: 'h' },
				output: { type: 'string', short: 'o' },
			},
		});
	} catch (err) {
		console.error((err as Error).message);
		console.error(USAGE);
		process.exit(1);
	}
}

function main(): void {
	console.log('Resume Templater CLI');

	const { values, positionals } = parseCliArgs();
	if (values.help) {
		console.log(USAGE);
		return;
	}
	if (positionals.length !== 2) {
		console.error(USAGE);
		process.exit(1);
	}
	const [firstArg, secondArg] = positionals as [string, string];
	let transform: XmlTransform;
	let templateName: string;
	let extraFiles: Record<string, Buffer> = {};
	// A cover letter must fit on 1 page; a resume on 2 (content flows freely).
	let maxPages = 1;
	let documentKind = 'Cover letter';
	if (firstArg === 'resume') {
		const resumeFile = secondArg;
		let resume: ReturnType<typeof parseResumeYaml>;
		try {
			resume = parseResumeYaml(readFileSync(resumeFile, 'utf8'));
		} catch (err) {
			throw new Error(`${resumeFile}: ${(err as Error).message}`);
		}
		templateName = `resume-${resume.language}`;
		maxPages = 2;
		documentKind = 'Resume';
		// `language` selects the template; `photo` is a file path, replaced by
		// frame geometry + package href for the template.
		const { language: _language, photo: photoPath, pdfMetadataFile, ...rest } = resume;
		const data: TemplateData = { ...rest };
		const subjectXml =
			pdfMetadataFile === undefined ? '' : loadSubject(resumeFile, pdfMetadataFile);
		if (photoPath !== undefined) {
			const loaded = loadPhoto(resumeFile, photoPath);
			data.photo = loaded.photo;
			extraFiles = loaded.extraFiles;
		}
		// The photo also needs a file-entry in the package manifest.
		transform = (fileName, xml) => {
			if (fileName === 'meta.xml') {
				return renderTemplate(xml, { ...data, subjectXml });
			}
			return fileName === 'content.xml' || fileName === 'META-INF/manifest.xml'
				? renderTemplate(xml, data)
				: xml;
		};
		console.log(`Substituting placeholders from ${resumeFile}`);
	} else {
		const personalFile = firstArg;
		const jobFile = secondArg;
		let job: JobData;
		try {
			job = parseJobText(readFileSync(jobFile, 'utf8'));
		} catch (err) {
			throw new Error(`${jobFile}: ${(err as Error).message}`);
		}
		// `language` is a required template selector; remove it from the substitution data.
		const language = job.fields.language;
		if (language === undefined) {
			throw new Error(`${jobFile}: missing required header key "language"`);
		}
		delete job.fields.language;
		templateName = `cover-letter-${language}`;
		const data: TemplateData = {
			...loadData(personalFile),
			...job.fields,
			bodyParagraphs: job.bodyParagraphs,
			// The letter date is always the current date.
			date: formatLetterDate(new Date(), language),
		};
		// Placeholders live in content.xml, styles.xml (LinkedIn footer) and meta.xml (title).
		transform = (fileName, xml) =>
			fileName === 'content.xml' || fileName === 'styles.xml' || fileName === 'meta.xml'
				? renderTemplate(xml, data)
				: xml;
		console.log(`Substituting placeholders from ${personalFile} + ${jobFile}`);
	}

	const libreOfficePath = findLibreOffice();
	if (libreOfficePath) {
		console.log(`Found LibreOffice: ${libreOfficePath}`);
	} else {
		console.warn('LibreOffice not detected; skipping PDF export and page-count check (ODT only).');
	}

	// Templates live in src/templates, one level above both src/ and dist/
	const templatesDir = fileURLToPath(new URL('../src/templates/', import.meta.url));

	// --output names the single .odt file; otherwise it is named after the template.
	const outputArg = values.output;
	let outFile: string;
	let outputDir: string;
	if (outputArg !== undefined) {
		if (extname(outputArg).toLowerCase() !== '.odt') {
			console.error(`Output file must have an .odt extension: ${outputArg}`);
			process.exit(1);
		}
		outFile = resolve(outputArg);
		outputDir = dirname(outFile);
	} else {
		outputDir = join(process.cwd(), 'output');
		outFile = join(outputDir, `${templateName}.odt`);
	}

	packOdt(join(templatesDir, templateName), outFile, transform, extraFiles);
	console.log(`Generated ${outFile}`);

	if (libreOfficePath) {
		const pdfFile = convertOdtToPdf(libreOfficePath, outFile, outputDir);
		console.log(`Generated ${pdfFile}`);

		const pages = countPdfPages(pdfFile);
		if (pages > maxPages) {
			throw new Error(
				`${documentKind} is ${pages} pages long; it must fit on ${maxPages === 1 ? '1 page' : `${maxPages} pages`}. Shorten the content in the data file. Offending files: ${outFile}, ${pdfFile}`,
			);
		}
	}
}

main();
