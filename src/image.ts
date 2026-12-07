/**
 * Minimal JPEG/PNG inspection for resume photos: format detection via
 * magic bytes and pixel dimensions, read straight from the file headers
 * (no external dependencies).
 */

export interface ImageInfo {
	mimeType: string;
	/** Package file extension matching the format ('jpg' or 'png'). */
	extension: string;
	width: number;
	height: number;
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Read dimensions from the mandatory first PNG chunk (IHDR). */
function readPng(buf: Buffer): ImageInfo | undefined {
	if (buf.length < 8 || !buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
		return undefined;
	}
	// Layout: signature(8) + chunk length(4) + chunk type(4) + width(4) + height(4).
	if (buf.length < 24 || buf.toString('ascii', 12, 16) !== 'IHDR') {
		throw new Error('invalid PNG (missing IHDR chunk)');
	}
	return {
		mimeType: 'image/png',
		extension: 'png',
		width: buf.readUInt32BE(16),
		height: buf.readUInt32BE(20),
	};
}

/** True for Start-Of-Frame markers (SOF0–SOF15 except DHT/JPG/DAC). */
function isSofMarker(marker: number): boolean {
	return marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
}

/** Walk JPEG segments until a Start-Of-Frame header yields the dimensions. */
function readJpeg(buf: Buffer): ImageInfo | undefined {
	if (buf.length < 2 || buf[0] !== 0xff || buf[1] !== 0xd8) {
		return undefined;
	}
	let offset = 2;
	while (offset + 1 < buf.length) {
		if (buf[offset] !== 0xff) {
			throw new Error('invalid JPEG (expected segment marker)');
		}
		// Skip any fill bytes (0xFF padding before the marker code).
		while (buf[offset + 1] === 0xff && offset + 2 < buf.length) {
			offset += 1;
		}
		const marker = buf[offset + 1] ?? 0;
		if (marker === 0xd9 || marker === 0xda) {
			break; // end of image / start of scan: no SOF found
		}
		// Standalone markers without a payload: TEM and RST0–RST7.
		if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
			offset += 2;
			continue;
		}
		if (offset + 4 > buf.length) {
			break;
		}
		const length = buf.readUInt16BE(offset + 2); // includes the length field itself
		if (length < 2) {
			throw new Error('invalid JPEG (bad segment length)');
		}
		if (isSofMarker(marker)) {
			// SOF payload: length(2) + precision(1) + height(2) + width(2).
			if (offset + 9 > buf.length) {
				break;
			}
			return {
				mimeType: 'image/jpeg',
				extension: 'jpg',
				width: buf.readUInt16BE(offset + 7),
				height: buf.readUInt16BE(offset + 5),
			};
		}
		offset += 2 + length;
	}
	throw new Error('invalid JPEG (no frame header found)');
}

/** Detect the image format and read its pixel dimensions. Throws on bad input. */
export function readImage(buf: Buffer): ImageInfo {
	const info = readPng(buf) ?? readJpeg(buf);
	if (info === undefined) {
		throw new Error('unsupported image format (expected JPEG or PNG)');
	}
	if (info.width === 0 || info.height === 0) {
		throw new Error('image has zero width or height');
	}
	return info;
}
