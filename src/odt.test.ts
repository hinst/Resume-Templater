import { strict as assert } from 'node:assert';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { inflateRawSync } from 'node:zlib';
import { packOdt } from './odt.js';

/** Read local-file-header entries from a ZIP buffer (no central directory). */
function readEntries(zip: Buffer): { name: string; method: number; data: Buffer }[] {
	const entries: { name: string; method: number; data: Buffer }[] = [];
	let offset = 0;
	while (offset + 4 <= zip.length && zip.readUInt32LE(offset) === 0x04034b50) {
		const method = zip.readUInt16LE(offset + 8);
		const compressedSize = zip.readUInt32LE(offset + 18);
		const nameLength = zip.readUInt16LE(offset + 26);
		const extraLength = zip.readUInt16LE(offset + 28);
		const nameStart = offset + 30;
		const dataStart = nameStart + nameLength + extraLength;
		const payload = zip.subarray(dataStart, dataStart + compressedSize);
		entries.push({
			name: zip.toString('utf8', nameStart, nameStart + nameLength),
			method,
			data: method === 0 ? payload : inflateRawSync(payload),
		});
		offset = dataStart + compressedSize;
	}
	return entries;
}

test('packOdt packs extra in-memory files alongside the template', () => {
	const dir = mkdtempSync(join(tmpdir(), 'odt-test-'));
	try {
		const templateDir = join(dir, 'template');
		const outFile = join(dir, 'out.odt');
		mkdirSync(templateDir);
		writeFileSync(join(templateDir, 'mimetype'), 'application/vnd.oasis.opendocument.text');
		writeFileSync(join(templateDir, 'content.xml'), '<content><%= it.name %></content>');
		const photo = Buffer.from([0xff, 0xd8, 0x00, 0xff, 0xd9]);
		packOdt(templateDir, outFile, (_fileName, xml) => xml.replace('<%= it.name %>', 'Erika'), {
			'Pictures/photo.jpg': photo,
		});
		const entries = readEntries(readFileSync(outFile));
		assert.equal(entries[0]?.name, 'mimetype');
		assert.equal(entries[0]?.method, 0); // stored uncompressed, first entry
		const content = entries.find((e) => e.name === 'content.xml');
		assert.equal(content?.data.toString('utf8'), '<content>Erika</content>');
		const packedPhoto = entries.find((e) => e.name === 'Pictures/photo.jpg');
		assert.deepEqual(packedPhoto?.data, photo);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test('packOdt rejects extra files that collide with template files', () => {
	const dir = mkdtempSync(join(tmpdir(), 'odt-test-'));
	try {
		writeFileSync(join(dir, 'mimetype'), 'application/vnd.oasis.opendocument.text');
		assert.throws(
			() => packOdt(dir, join(dir, 'out.odt'), undefined, { mimetype: Buffer.from('x') }),
			(err: unknown) => (err as Error).message.includes('collides with template file'),
		);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
