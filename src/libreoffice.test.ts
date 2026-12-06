import { strict as assert } from 'node:assert';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { countPdfPages } from './libreoffice.js';

/** Run `fn` with a temporary PDF file containing `content`. */
function withPdf(content: string, fn: (file: string) => void): void {
	const dir = mkdtempSync(join(tmpdir(), 'resume-templater-test-'));
	try {
		const file = join(dir, 'test.pdf');
		writeFileSync(file, content, 'latin1');
		fn(file);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

test('countPdfPages counts a single page object', () => {
	withPdf('%PDF-1.7\n1 0 obj\n<< /Type/Page/Parent 17 0 R >>\nendobj\n%%EOF', (file) => {
		assert.equal(countPdfPages(file), 1);
	});
});

test('countPdfPages ignores the /Pages tree node and other types', () => {
	const content =
		'%PDF-1.7\n' +
		'<< /Type /Pages /Kids [2 0 R 3 0 R] /Count 2 >>\n' +
		'<< /Type /Page /Parent 1 0 R >>\n' +
		'<< /Type /Page /Parent 1 0 R >>\n' +
		'<< /Type /Font /Subtype /Type1 >>\n' +
		'<< /Type /Catalog /Pages 1 0 R >>\n' +
		'%%EOF';
	withPdf(content, (file) => {
		assert.equal(countPdfPages(file), 2);
	});
});

test('countPdfPages handles whitespace between /Type and /Page', () => {
	withPdf('<< /Type\r\n\t/Page >>\n<< /Type /Page>>', (file) => {
		assert.equal(countPdfPages(file), 2);
	});
});

test('countPdfPages does not count names that merely start with /Page', () => {
	withPdf('<< /Type /Pages >> << /Type /PageLayout >>', (file) => {
		assert.throws(
			() => countPdfPages(file),
			(err) => err instanceof Error && err.message.includes('Could not determine page count'),
		);
	});
});

test('countPdfPages throws when no page objects are present', () => {
	withPdf('%PDF-1.7\nno page tree here\n%%EOF', (file) => {
		assert.throws(
			() => countPdfPages(file),
			(err) => err instanceof Error && err.message.includes('Could not determine page count'),
		);
	});
});
