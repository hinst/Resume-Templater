#!/usr/bin/env node

import { readFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { formatLetterDate } from './date.js';
import { type JobData, parseJobText } from './jobData.js';
import { convertOdtToPdf, countPdfPages, findLibreOffice } from './libreoffice.js';
import { packOdt, type XmlTransform } from './odt.js';
import { parseResumeYaml } from './resumeData.js';
import { type LocalizedString, renderTemplate, type TemplateData } from './xmlTemplate.js';

type PersonalData = Record<string, string | LocalizedString>;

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
	// A cover letter must fit on 1 page; a resume on 2 (page 2 starts at Education).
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
		// `language` only selects the template; it is not a placeholder.
		const { language: _language, ...data } = resume;
		transform = (fileName, xml) =>
			fileName === 'content.xml' || fileName === 'meta.xml' ? renderTemplate(xml, data) : xml;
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

	packOdt(join(templatesDir, templateName), outFile, transform);
	console.log(`Generated ${outFile}`);

	if (libreOfficePath) {
		const pdfFile = convertOdtToPdf(libreOfficePath, outFile, outputDir);
		console.log(`Generated ${pdfFile}`);

		// A cover letter must fit on a single page; a resume on two.
		const pages = countPdfPages(pdfFile);
		if (pages > maxPages) {
			throw new Error(
				`${documentKind} is ${pages} pages long; it must fit on ${maxPages === 1 ? '1 page' : `${maxPages} pages`}. Shorten the content in the data file. Offending files: ${outFile}, ${pdfFile}`,
			);
		}
	}
}

main();
