#!/usr/bin/env node

import { readFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { formatLetterDate } from './date.js';
import { type JobData, parseJobText } from './jobData.js';
import { convertOdtToPdf, countPdfPages, findLibreOffice } from './libreoffice.js';
import { packOdt, type XmlTransform } from './odt.js';
import { renderTemplate, type TemplateData } from './xmlTemplate.js';

const TEMPLATES = ['cover-letter-de', 'cover-letter-en'];

/**
 * Load a JSON object for placeholder substitution. Values are strings or
 * one-level objects of strings for localized fields (e.g. `country.en`).
 */
function loadData(file: string): Record<string, string | Record<string, string>> {
	const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
	if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
		throw new Error(`Data file must be a JSON object: ${file}`);
	}
	const data: Record<string, string | Record<string, string>> = {};
	for (const [key, value] of Object.entries(parsed)) {
		if (typeof value === 'string') {
			data[key] = value;
		} else if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
			const localized: Record<string, string> = {};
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
	'  -o, --output  Output .odt file path (requires data files).\n' +
	'                Defaults to output/cover-letter-<language>.odt in the current directory.\n' +
	'                Without data files (debug packing) output always goes to ./output.';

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
	if (positionals.length === 1 || positionals.length > 2) {
		console.error(USAGE);
		process.exit(1);
	}
	const [personalFile, jobFile] = positionals;
	let transform: XmlTransform | undefined;
	let templates = TEMPLATES;
	if (personalFile && jobFile) {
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
		templates = [`cover-letter-${language}`];
		const data: TemplateData = {
			...loadData(personalFile),
			...job.fields,
			bodyParagraphs: job.bodyParagraphs,
			// The letter date is always the current date.
			date: formatLetterDate(new Date(), language),
		};
		// Placeholders live in content.xml and styles.xml (LinkedIn footer).
		transform = (fileName, xml) =>
			fileName === 'content.xml' || fileName === 'styles.xml' ? renderTemplate(xml, data) : xml;
		console.log(`Substituting placeholders from ${personalFile} + ${jobFile}`);
	} else {
		console.log('No data files given; packing templates as-is.');
	}

	const libreOfficePath = findLibreOffice();
	if (libreOfficePath) {
		console.log(`Found LibreOffice: ${libreOfficePath}`);
	} else {
		console.warn('LibreOffice not detected; skipping PDF export and page-count check (ODT only).');
	}

	// Templates live in src/templates, one level above both src/ and dist/
	const templatesDir = fileURLToPath(new URL('../src/templates/', import.meta.url));

	// --output names a single .odt file and only applies when data files select
	// exactly one template. Debug packing (no data files) always uses ./output.
	const outputArg = values.output;
	let outputDir = join(process.cwd(), 'output');
	let singleOutFile: string | undefined;
	if (outputArg !== undefined) {
		if (templates.length !== 1) {
			console.error('--output requires data files; debug packing always writes to ./output.');
			process.exit(1);
		}
		if (extname(outputArg).toLowerCase() !== '.odt') {
			console.error(`Output file must have an .odt extension: ${outputArg}`);
			process.exit(1);
		}
		singleOutFile = resolve(outputArg);
		outputDir = dirname(singleOutFile);
	}

	for (const name of templates) {
		const outFile = singleOutFile ?? join(outputDir, `${name}.odt`);
		packOdt(join(templatesDir, name), outFile, transform);
		console.log(`Generated ${outFile}`);

		if (libreOfficePath) {
			const pdfFile = convertOdtToPdf(libreOfficePath, outFile, outputDir);
			console.log(`Generated ${pdfFile}`);

			// A cover letter must fit on a single page.
			const pages = countPdfPages(pdfFile);
			if (pages > 1) {
				throw new Error(
					`Cover letter is ${pages} pages long; it must fit on 1 page. Shorten the body text in the job file. Offending files: ${outFile}, ${pdfFile}`,
				);
			}
		}
	}
}

main();
