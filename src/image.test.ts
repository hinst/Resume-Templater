import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { deflateSync } from 'node:zlib';
import { readImage } from './image.js';

/** True if the thrown error message contains the given text. */
function messageContains(text: string) {
	return (err: unknown) => (err as Error).message.includes(text);
}

/** Build a syntactically valid PNG with the given IHDR dimensions. */
function makePng(width: number, height: number): Buffer {
	const ihdr = Buffer.alloc(13);
	ihdr.writeUInt32BE(width, 0);
	ihdr.writeUInt32BE(height, 4);
	ihdr[8] = 8; // bit depth
	ihdr[9] = 2; // color type: truecolor
	const chunk = (type: string, data: Buffer) => {
		const len = Buffer.alloc(4);
		len.writeUInt32BE(data.length);
		// CRC is not checked by readImage; zero fill keeps the helper simple.
		return Buffer.concat([len, Buffer.from(type, 'ascii'), data, Buffer.alloc(4)]);
	};
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk('IHDR', ihdr),
		chunk('IDAT', deflateSync(Buffer.alloc(0))),
		chunk('IEND', Buffer.alloc(0)),
	]);
}

/** Build a JPEG: SOI + APP0 segment + SOF0 with the given dimensions + EOI. */
function makeJpeg(width: number, height: number): Buffer {
	const app0Payload = Buffer.alloc(16); // length + dummy JFIF data
	app0Payload.writeUInt16BE(16, 0);
	const sofPayload = Buffer.alloc(17);
	sofPayload.writeUInt16BE(17, 0); // length
	sofPayload[2] = 8; // precision
	sofPayload.writeUInt16BE(height, 3);
	sofPayload.writeUInt16BE(width, 5);
	sofPayload[7] = 3; // components
	return Buffer.concat([
		Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
		app0Payload,
		Buffer.from([0xff, 0xc0]),
		sofPayload,
		Buffer.from([0xff, 0xd9]),
	]);
}

test('readImage reads PNG dimensions from IHDR', () => {
	assert.deepEqual(readImage(makePng(350, 450)), {
		mimeType: 'image/png',
		extension: 'png',
		width: 350,
		height: 450,
	});
});

test('readImage reads JPEG dimensions from SOF0 after other segments', () => {
	assert.deepEqual(readImage(makeJpeg(1000, 1000)), {
		mimeType: 'image/jpeg',
		extension: 'jpg',
		width: 1000,
		height: 1000,
	});
});

test('readImage skips JPEG fill bytes and standalone markers', () => {
	const jpeg = makeJpeg(80, 100);
	// Insert padding (extra 0xFF) before SOF and a TEM marker after SOI.
	const withExtras = Buffer.concat([
		jpeg.subarray(0, 2), // SOI
		Buffer.from([0xff, 0x01]), // TEM (standalone)
		jpeg.subarray(2, 20), // APP0 segment (marker + 16-byte payload)
		Buffer.from([0xff]), // fill byte before the SOF marker
		jpeg.subarray(20),
	]);
	const info = readImage(withExtras);
	assert.equal(info.width, 80);
	assert.equal(info.height, 100);
});

test('readImage rejects unsupported formats', () => {
	assert.throws(
		() => readImage(Buffer.from('GIF89a....')),
		messageContains('unsupported image format'),
	);
	assert.throws(() => readImage(Buffer.alloc(0)), messageContains('unsupported image format'));
});

test('readImage rejects truncated headers', () => {
	assert.throws(() => readImage(makePng(10, 10).subarray(0, 20)), messageContains('invalid PNG'));
	assert.throws(
		() => readImage(Buffer.from([0xff, 0xd8, 0xff, 0xd9])),
		messageContains('invalid JPEG (no frame header found)'),
	);
});

test('readImage rejects zero dimensions', () => {
	assert.throws(() => readImage(makePng(0, 10)), messageContains('zero width or height'));
});
