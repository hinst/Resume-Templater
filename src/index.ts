#!/usr/bin/env node

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { formatLetterDate } from './date.js';
import { type JobData, parseJobText } from './jobData.js';
import { convertOdtToPdf, findLibreOffice } from './libreoffice.js';
import { packOdt, type XmlTransform } from './odt.js';
import { renderTemplate, type TemplateData } from './xmlTemplate.js';

const TEMPLATES = ['cover-letter-de', 'cover-letter-en'];

/** Load a flat string-to-string JSON object for placeholder substitution. */
function loadData(file: string): Record<string, string> {
	const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
	if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
		throw new Error(`Data file must be a JSON object: ${file}`);
	}
	const data: Record<string, string> = {};
	for (const [key, value] of Object.entries(parsed)) {
		if (typeof value !== 'string') {
			throw new Error(`Value for "${key}" must be a string in ${file}`);
		}
		data[key] = value;
	}
	return data;
}

const USAGE = 'Usage: resume-templater <personal.json> <job.txt>';

function parseCliArgs() {
	try {
		return parseArgs({
			allowPositionals: true,
			options: {
				help: { type: 'boolean', short: 'h' },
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
			// Unreachable: parseJobText validates the required language key.
			throw new Error(`${jobFile}: missing required header key "language"`);
		}
		delete job.fields.language;
		templates = [`cover-letter-${language}`];
		const data: TemplateData = {
			...loadData(personalFile),
			...job.fields,
			bodyParagraphs: job.bodyParagraphs,
			// Always use the current date, formatted for the template language.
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
		console.warn('LibreOffice not detected; skipping PDF export (ODT only).');
	}

	// Templates live in src/templates, one level above both src/ and dist/
	const templatesDir = fileURLToPath(new URL('../src/templates/', import.meta.url));
	const outputDir = join(process.cwd(), 'output');

	for (const name of templates) {
		const outFile = join(outputDir, `${name}.odt`);
		packOdt(join(templatesDir, name), outFile, transform);
		console.log(`Generated ${outFile}`);

		if (libreOfficePath) {
			const pdfFile = convertOdtToPdf(libreOfficePath, outFile, outputDir);
			console.log(`Generated ${pdfFile}`);
		}
	}
}

main();
