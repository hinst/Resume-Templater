#!/usr/bin/env node

import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { findLibreOffice } from "./libreoffice.js";
import { packOdt } from "./odt.js";

const TEMPLATES = ["cover-letter-de", "cover-letter-en"];

function main(): void {
	console.log("Resume Templater CLI");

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
	mkdirSync(outputDir, { recursive: true });

	for (const name of TEMPLATES) {
		const outFile = join(outputDir, `${name}.odt`);
		packOdt(join(templatesDir, name), outFile);
		console.log(`Generated ${outFile}`);
	}
}

main();
