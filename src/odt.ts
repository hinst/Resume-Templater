import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { deflateRawSync } from 'node:zlib';

/**
 * Minimal ZIP writer for unpacked ODT packages.
 * Per the ODF spec, `mimetype` must be the first entry, stored uncompressed,
 * with no extra field; all other entries are deflated.
 */

const CRC_TABLE = (() => {
	const table = new Uint32Array(256);
	for (let n = 0; n < 256; n++) {
		let c = n;
		for (let k = 0; k < 8; k++) {
			c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
		}
		table[n] = c >>> 0;
	}
	return table;
})();

function crc32(buf: Buffer): number {
	let c = 0xffffffff;
	for (const byte of buf) {
		c = (CRC_TABLE[(c ^ byte) & 0xff] ?? 0) ^ (c >>> 8);
	}
	return (c ^ 0xffffffff) >>> 0;
}

function collectFiles(dir: string, base: string): string[] {
	const files: string[] = [];
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const fullPath = join(dir, entry.name);
		if (entry.isDirectory()) {
			files.push(...collectFiles(fullPath, base));
		} else {
			files.push(relative(base, fullPath).split(sep).join('/'));
		}
	}
	return files;
}

function dosDateTime(date: Date): { time: number; date: number } {
	return {
		time: (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1),
		date:
			(Math.max(0, date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
	};
}

/**
 * Optional per-file text transform, applied to `.xml` entries only
 * (e.g. Eta tag substitution in `content.xml`).
 * Receives the POSIX-style file name relative to the package root.
 */
export type XmlTransform = (fileName: string, xml: string) => string;

/**
 * Pack an unpacked ODT template directory into a valid `.odt` file.
 * `extraFiles` adds in-memory entries (POSIX-style package paths, e.g.
 * `Pictures/photo.jpg`) that are not part of the template directory;
 * they are packed as-is (no text transform).
 */
export function packOdt(
	templateDir: string,
	outFile: string,
	transform?: XmlTransform,
	extraFiles: Record<string, Buffer> = {},
): void {
	const templateFiles = collectFiles(templateDir, templateDir);
	for (const name of Object.keys(extraFiles)) {
		if (templateFiles.includes(name)) {
			throw new Error(`Extra file collides with template file: ${name}`);
		}
	}
	const files = [...templateFiles, ...Object.keys(extraFiles)].sort();
	if (!files.includes('mimetype')) {
		throw new Error(`Not an ODT package (missing mimetype): ${templateDir}`);
	}
	const ordered = ['mimetype', ...files.filter((f) => f !== 'mimetype')];

	const { time, date } = dosDateTime(new Date());
	const localParts: Buffer[] = [];
	const centralParts: Buffer[] = [];
	let offset = 0;

	for (const name of ordered) {
		const extra = Object.hasOwn(extraFiles, name);
		let data = extra ? (extraFiles[name] as Buffer) : readFileSync(join(templateDir, name));
		if (transform && !extra && name.endsWith('.xml')) {
			data = Buffer.from(transform(name, data.toString('utf8')), 'utf8');
		}
		const stored = name === 'mimetype';
		const payload = stored ? data : deflateRawSync(data, { level: 9 });
		const crc = crc32(data);
		const nameBuf = Buffer.from(name, 'utf8');
		const method = stored ? 0 : 8;

		const local = Buffer.alloc(30);
		local.writeUInt32LE(0x04034b50, 0); // local file header signature
		local.writeUInt16LE(20, 4); // version needed to extract
		local.writeUInt16LE(0x0800, 6); // flags: UTF-8 file names
		local.writeUInt16LE(method, 8);
		local.writeUInt16LE(time, 10);
		local.writeUInt16LE(date, 12);
		local.writeUInt32LE(crc, 14);
		local.writeUInt32LE(payload.length, 18);
		local.writeUInt32LE(data.length, 22);
		local.writeUInt16LE(nameBuf.length, 26);
		local.writeUInt16LE(0, 28); // extra field length
		localParts.push(local, nameBuf, payload);

		const central = Buffer.alloc(46);
		central.writeUInt32LE(0x02014b50, 0); // central directory signature
		central.writeUInt16LE(20, 4); // version made by
		central.writeUInt16LE(20, 6); // version needed to extract
		central.writeUInt16LE(0x0800, 8);
		central.writeUInt16LE(method, 10);
		central.writeUInt16LE(time, 12);
		central.writeUInt16LE(date, 14);
		central.writeUInt32LE(crc, 16);
		central.writeUInt32LE(payload.length, 20);
		central.writeUInt32LE(data.length, 24);
		central.writeUInt16LE(nameBuf.length, 28);
		// extra/comment lengths, disk number, internal attrs: zero
		central.writeUInt32LE(0, 38); // external attrs
		central.writeUInt32LE(offset, 42); // local header offset
		centralParts.push(central, nameBuf);

		offset += local.length + nameBuf.length + payload.length;
	}

	const centralDir = Buffer.concat(centralParts);
	const eocd = Buffer.alloc(22);
	eocd.writeUInt32LE(0x06054b50, 0); // end of central directory signature
	eocd.writeUInt16LE(ordered.length, 8);
	eocd.writeUInt16LE(ordered.length, 10);
	eocd.writeUInt32LE(centralDir.length, 12);
	eocd.writeUInt32LE(offset, 16);

	mkdirSync(dirname(outFile), { recursive: true });
	writeFileSync(outFile, Buffer.concat([...localParts, centralDir, eocd]));
}
