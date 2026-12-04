#!/usr/bin/env node

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { findLibreOffice } from "./libreoffice.js";
import { packOdt, type XmlTransform } from "./odt.js";
import { renderTemplate } from "./xmlTemplate.js";

const TEMPLATES = ["cover-letter-de", "cover-letter-en"];

/** Load a flat string-to-string JSON object for placeholder substitution. */
function loadData(file: string): Record<string, string> {
	const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
	if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
		throw new Error(`Data file must be a JSON object: ${file}`);
	}
	const data: Record<string, string> = {};
	for (const [key, value] of Object.entries(parsed)) {
		if (typeof value !== "string") {
			throw new Error(`Value for "${key}" must be a string in ${file}`);
		}
		data[key] = value;
	}
	return data;
}

function main(): void {
	console.log("Resume Templater CLI");

	const dataFile = process.argv[2];
	let transform: XmlTransform | undefined;
	if (dataFile) {
		const data = loadData(dataFile);
		// Placeholders live in content.xml only; meta.xml mentions ${...}
		// syntax in its description text and must not be substituted.
		transform = (fileName, xml) =>
			fileName === "content.xml" ? renderTemplate(xml, data) : xml;
		console.log(`Substituting placeholders from ${dataFile}`);
	} else {
		console.log("No data file given; packing templates as-is.");
	}

	const soffice = findLibreOffice();
	if (soffice) {
		console.log(`Found LibreOffice: ${soffice}`);
	} else {
		console.warn(
			"LibreOffice not detected (needed later for PDF export); continuing with ODT generation.",
		);
	}

	// Templates live in src/templates, one level above both src/ and dist/
	const templatesDir = fileURLToPath(
		new URL("../src/templates/", import.meta.url),
	);
	const outputDir = join(process.cwd(), "output");

	for (const name of TEMPLATES) {
		const outFile = join(outputDir, `${name}.odt`);
		packOdt(join(templatesDir, name), outFile, transform);
		console.log(`Generated ${outFile}`);
	}
}

main();
