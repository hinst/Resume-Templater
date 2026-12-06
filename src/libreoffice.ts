import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Detect an installed LibreOffice on Windows by checking standard
 * installation directories only (no PATH lookup).
 * Returns the full path to `soffice.exe`, or `null` if not found.
 */
export function findLibreOffice(): string | null {
	if (process.platform !== 'win32') {
		return null;
	}

	const candidates: string[] = [];
	const programFiles = process.env.PROGRAMFILES;
	const programFilesX86 = process.env['PROGRAMFILES(X86)'];

	if (programFiles) {
		candidates.push(join(programFiles, 'LibreOffice', 'program', 'soffice.exe'));
	}
	if (programFilesX86) {
		candidates.push(join(programFilesX86, 'LibreOffice', 'program', 'soffice.exe'));
	}
	for (const candidate of candidates) {
		if (existsSync(candidate)) {
			return candidate;
		}
	}
	return null;
}

/**
 * Convert an ODT file to PDF using LibreOffice in headless mode.
 * Uses a temporary user profile so it works even while another
 * LibreOffice instance is running. Returns the path to the PDF.
 */
export function convertOdtToPdf(sofficePath: string, odtFile: string, outDir: string): string {
	const profileDir = mkdtempSync(join(tmpdir(), 'resume-templater-lo-'));
	try {
		execFileSync(
			sofficePath,
			[
				`-env:UserInstallation=${pathToFileURL(profileDir).href}`,
				'--headless',
				'--convert-to',
				'pdf',
				'--outdir',
				outDir,
				odtFile,
			],
			{ stdio: 'pipe' },
		);
	} finally {
		rmSync(profileDir, { recursive: true, force: true });
	}
	const pdfFile = join(outDir, `${basename(odtFile, '.odt')}.pdf`);
	if (!existsSync(pdfFile)) {
		throw new Error(`LibreOffice did not produce a PDF for ${odtFile}`);
	}
	return pdfFile;
}

const PDF_WHITESPACE = ' \t\r\n\f\0';
const PDF_DELIMITERS = '()<>[]{}/%';

/**
 * Count the pages of a PDF by scanning for page objects (`/Type /Page`).
 * `/Type /Pages` (the page-tree root) is deliberately not counted. Works
 * for LibreOffice exports, which keep the page tree uncompressed.
 * Throws if no page objects can be found (e.g. fully compressed PDF).
 */
export function countPdfPages(pdfFile: string): number {
	const content = readFileSync(pdfFile).toString('latin1');
	let count = 0;
	let index = 0;
	while (true) {
		const typeIndex = content.indexOf('/Type', index);
		if (typeIndex === -1) {
			break;
		}
		index = typeIndex + '/Type'.length;
		let cursor = index;
		while (cursor < content.length && PDF_WHITESPACE.includes(content.charAt(cursor))) {
			cursor++;
		}
		if (!content.startsWith('/Page', cursor)) {
			continue;
		}
		const after = content[cursor + '/Page'.length];
		// The name must end here: "/Pages" or "/PageFoo" are different names.
		if (after === undefined || PDF_WHITESPACE.includes(after) || PDF_DELIMITERS.includes(after)) {
			count++;
		}
	}
	if (count === 0) {
		throw new Error(`Could not determine page count of ${pdfFile}`);
	}
	return count;
}
