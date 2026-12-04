import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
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
