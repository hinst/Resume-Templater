import { existsSync } from "node:fs";
import { join } from "node:path";

/**
 * Detect an installed LibreOffice on Windows by checking standard
 * installation directories only (no PATH lookup).
 * Returns the full path to `soffice.exe`, or `null` if not found.
 */
export function findLibreOffice(): string | null {
	if (process.platform !== "win32") {
		return null;
	}

	const candidates: string[] = [];
	const programFiles = process.env.PROGRAMFILES;
	const programFilesX86 = process.env["PROGRAMFILES(X86)"];

	if (programFiles) {
		candidates.push(
			join(programFiles, "LibreOffice", "program", "soffice.exe"),
		);
	}
	if (programFilesX86) {
		candidates.push(
			join(programFilesX86, "LibreOffice", "program", "soffice.exe"),
		);
	}
	for (const candidate of candidates) {
		if (existsSync(candidate)) {
			return candidate;
		}
	}
	return null;
}
