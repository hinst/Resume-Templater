import { existsSync } from "node:fs";
import { join } from "node:path";

/**
 * Detect an installed LibreOffice on Windows.
 * Returns the full path to `soffice.exe`, or `null` if not found.
 */
export function findLibreOffice(): string | null {
	if (process.platform !== "win32") {
		return null;
	}

	const candidates: string[] = [];
	const programFiles = process.env.PROGRAMFILES;
	const programFilesX86 = process.env["PROGRAMFILES(X86)"];
	const localAppData = process.env.LOCALAPPDATA;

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
	if (localAppData) {
		// Per-user installation
		candidates.push(
			join(localAppData, "Programs", "LibreOffice", "program", "soffice.exe"),
		);
	}

	// Fall back to a PATH lookup (equivalent of `where soffice`)
	for (const dir of (process.env.PATH ?? "").split(";")) {
		const trimmed = dir.trim().replace(/^"|"$/g, "");
		if (trimmed) {
			candidates.push(join(trimmed, "soffice.exe"));
		}
	}

	for (const candidate of candidates) {
		if (existsSync(candidate)) {
			return candidate;
		}
	}
	return null;
}
