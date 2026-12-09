import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import {
	isAsciiLetter,
	isBlankLine,
	isDigit,
	isHttpUrl,
	isSpaceOrTab,
	isWhitespace,
	normalizeNewlines,
	splitUrlWrapping,
	splitWords,
	stripQuotes,
} from './string.js';

test('normalizeNewlines converts CRLF and lone CR to LF', () => {
	assert.equal(normalizeNewlines('a\r\nb\rc\nd'), 'a\nb\nc\nd');
	assert.equal(normalizeNewlines('\r\n\r\n'), '\n\n');
	assert.equal(normalizeNewlines('\r'), '\n');
});

test('normalizeNewlines leaves LF-only and empty text unchanged', () => {
	assert.equal(normalizeNewlines('a\nb\n'), 'a\nb\n');
	assert.equal(normalizeNewlines(''), '');
	assert.equal(normalizeNewlines('no newlines'), 'no newlines');
});

test('isSpaceOrTab accepts only space and tab', () => {
	assert.equal(isSpaceOrTab(' '), true);
	assert.equal(isSpaceOrTab('\t'), true);
	assert.equal(isSpaceOrTab('\n'), false);
	assert.equal(isSpaceOrTab('\r'), false);
	assert.equal(isSpaceOrTab('a'), false);
	assert.equal(isSpaceOrTab(''), false);
	assert.equal(isSpaceOrTab('  '), false);
});

test('isDigit accepts only ASCII digits', () => {
	for (const char of '0123456789') {
		assert.equal(isDigit(char), true);
	}
	for (const char of ['a', ' ', '_', '\u0661', '', '12']) {
		assert.equal(isDigit(char), false);
	}
});

test('isAsciiLetter accepts only ASCII letters', () => {
	for (const char of 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ') {
		assert.equal(isAsciiLetter(char), true);
	}
	for (const char of ['0', '_', '-', 'ä', 'É', '', 'ab']) {
		assert.equal(isAsciiLetter(char), false);
	}
});

test('isWhitespace matches any Unicode whitespace character', () => {
	for (const char of [' ', '\t', '\n', '\r', '\v', '\f', '\u00a0', '\u2028', '\u2029', '\u3000']) {
		assert.equal(isWhitespace(char), true, `expected whitespace: ${JSON.stringify(char)}`);
	}
	for (const char of ['a', '1', '_', '-', '\u200b']) {
		assert.equal(isWhitespace(char), false, `expected non-whitespace: ${JSON.stringify(char)}`);
	}
	assert.equal(isWhitespace(''), true); // "".trim() === ""
});

test('isBlankLine accepts empty and space/tab-only lines', () => {
	assert.equal(isBlankLine(''), true);
	assert.equal(isBlankLine(' '), true);
	assert.equal(isBlankLine('\t'), true);
	assert.equal(isBlankLine(' \t \t'), true);
});

test('isBlankLine rejects lines with any other character', () => {
	assert.equal(isBlankLine('a'), false);
	assert.equal(isBlankLine('  x  '), false);
	assert.equal(isBlankLine('\t\f'), false);
	assert.equal(isBlankLine('\u00a0'), false);
});

test('splitWords splits on whitespace runs and collapses them', () => {
	assert.deepEqual(splitWords('one two three'), ['one', 'two', 'three']);
	assert.deepEqual(splitWords('  one \t two\n\nthree  '), ['one', 'two', 'three']);
	assert.deepEqual(splitWords('one\ntwo'), ['one', 'two']);
});

test('splitWords handles Unicode whitespace', () => {
	assert.deepEqual(splitWords('one\u00a0two\u3000three'), ['one', 'two', 'three']);
});

test('splitWords returns empty array for empty or whitespace-only input', () => {
	assert.deepEqual(splitWords(''), []);
	assert.deepEqual(splitWords(' \t\n '), []);
});

test('splitWords keeps punctuation attached to words', () => {
	assert.deepEqual(splitWords('hello, world!'), ['hello,', 'world!']);
});

test('isHttpUrl accepts bare http(s) URLs only', () => {
	assert.equal(isHttpUrl('https://x.dev'), true);
	assert.equal(isHttpUrl('http://x.dev'), true);
	assert.equal(isHttpUrl('(https://x.dev)'), false);
	assert.equal(isHttpUrl('https:/x.dev'), false);
	assert.equal(isHttpUrl('ftp://x.dev'), false);
	assert.equal(isHttpUrl('mailto:x@y.dev'), false);
	assert.equal(isHttpUrl(''), false);
});

test('splitUrlWrapping strips punctuation around a word', () => {
	assert.deepEqual(splitUrlWrapping('(https://x.dev)'), { prefix: '(', core: 'https://x.dev' });
	assert.deepEqual(splitUrlWrapping('https://x.dev.,;'), { prefix: '', core: 'https://x.dev' });
	assert.deepEqual(splitUrlWrapping('<"https://x.dev">'), { prefix: '<"', core: 'https://x.dev' });
	assert.deepEqual(splitUrlWrapping('plain'), { prefix: '', core: 'plain' });
	assert.deepEqual(splitUrlWrapping(''), { prefix: '', core: '' });
});

test('splitUrlWrapping keeps closing parens that balance openers in the core', () => {
	assert.deepEqual(splitUrlWrapping('https://en.wikipedia.org/wiki/Foo_(bar)'), {
		prefix: '',
		core: 'https://en.wikipedia.org/wiki/Foo_(bar)',
	});
	assert.deepEqual(splitUrlWrapping('(https://en.wikipedia.org/wiki/Foo_(bar))'), {
		prefix: '(',
		core: 'https://en.wikipedia.org/wiki/Foo_(bar)',
	});
});

test('stripQuotes removes one pair of matching surrounding quotes', () => {
	assert.equal(stripQuotes('"hello"'), 'hello');
	assert.equal(stripQuotes("'hello'"), 'hello');
	assert.equal(stripQuotes('""'), '');
	assert.equal(stripQuotes("''"), '');
});

test('stripQuotes removes only the outermost pair', () => {
	assert.equal(stripQuotes('"\'hello\'"'), "'hello'");
	assert.equal(stripQuotes('""hello""'), '"hello"');
});

test('stripQuotes leaves unquoted, mismatched, and unbalanced values alone', () => {
	assert.equal(stripQuotes('plain'), 'plain');
	assert.equal(stripQuotes('"hello\''), '"hello\'');
	assert.equal(stripQuotes('\'hello"'), '\'hello"');
	assert.equal(stripQuotes('"unbalanced'), '"unbalanced');
	assert.equal(stripQuotes('"'), '"');
	assert.equal(stripQuotes("'"), "'");
	assert.equal(stripQuotes(''), '');
});

test('stripQuotes does not trim or touch inner content', () => {
	assert.equal(stripQuotes('"  spaced  "'), '  spaced  ');
	assert.equal(stripQuotes('"a: b"'), 'a: b');
	assert.equal(stripQuotes(' "quoted" '), ' "quoted" ');
});
