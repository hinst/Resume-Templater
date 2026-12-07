import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { escapeXml, renderTemplate } from './xmlTemplate.js';

const PARAGRAPH_LOOP =
	'<% it.bodyParagraphs.forEach(function (p) { %><text:p><%= p %></text:p><% }) %>';

test('escapeXml escapes all five XML special characters', () => {
	assert.equal(escapeXml(`&<>"'`), '&amp;&lt;&gt;&quot;&apos;');
});

test('escapeXml leaves plain text and unicode untouched', () => {
	assert.equal(escapeXml('Müller — café 日本'), 'Müller — café 日本');
});

test('escapeXml escapes ampersands exactly once', () => {
	assert.equal(escapeXml('A &amp; B'), 'A &amp;amp; B');
});

test('renderTemplate substitutes multiple and repeated placeholders', () => {
	assert.equal(
		renderTemplate('<p><%= it.a %> <%= it.b %> <%= it.a %></p>', { a: 'X', b: 'Y' }),
		'<p>X Y X</p>',
	);
});

test('renderTemplate escapes values for text and attribute contexts', () => {
	assert.equal(
		renderTemplate('<a href="<%= it.url %>"><%= it.label %></a>', {
			url: 'https://x.dev/?a=1&b=2',
			label: `R&D "team"`,
		}),
		`<a href="https://x.dev/?a=1&amp;b=2">R&amp;D &quot;team&quot;</a>`,
	);
});

test('renderTemplate converts newlines to <text:line-break/>', () => {
	assert.equal(
		renderTemplate('<p><%= it.body %></p>', { body: 'one\r\ntwo\rthree\nfour' }),
		'<p>one<text:line-break/>two<text:line-break/>three<text:line-break/>four</p>',
	);
});

test('renderTemplate escapes before inserting line breaks', () => {
	assert.equal(renderTemplate('<%= it.x %>', { x: 'a<b\nc' }), 'a&lt;b<text:line-break/>c');
});

test('renderTemplate output is not re-scanned for tags', () => {
	assert.equal(renderTemplate('<%= it.x %>', { x: '<% it.y %>' }), '&lt;% it.y %&gt;');
});

test('renderTemplate loops over body paragraphs', () => {
	assert.equal(
		renderTemplate(PARAGRAPH_LOOP, { bodyParagraphs: ['one', 'two & three'] }),
		'<text:p>one</text:p><text:p>two &amp; three</text:p>',
	);
});

test('renderTemplate renders nothing for an empty paragraph list', () => {
	assert.equal(renderTemplate(PARAGRAPH_LOOP, { bodyParagraphs: [] }), '');
});

test('renderTemplate throws on missing keys', () => {
	assert.throws(() => renderTemplate('<%= it.missing %>', {}), /Missing value for placeholder/);
});

test('renderTemplate supports Object.hasOwn guards for optional keys', () => {
	const tpl =
		"A<% if (Object.hasOwn(it, 'address1')) { %><text:line-break/><%= it.address1 %><% } %>B";
	assert.equal(renderTemplate(tpl, {}), 'AB');
	assert.equal(renderTemplate(tpl, { address1: 'X' }), 'A<text:line-break/>XB');
});

test('renderTemplate ignores extra data keys', () => {
	assert.equal(renderTemplate('<%= it.a %>', { a: '1', unused: '2' }), '1');
});

test('renderTemplate throws on unclosed tags', () => {
	assert.throws(() => renderTemplate('hello <%= it.name', { name: 'X' }), /unclosed tag/);
});

test('renderTemplate throws on malformed expressions', () => {
	assert.throws(() => renderTemplate('<%= %>', {}));
	assert.throws(() => renderTemplate('<%= a b %>', {}));
});

test('renderTemplate does not resolve inherited object properties', () => {
	assert.throws(() => renderTemplate('<%= it.constructor %>', {}), /Missing value for placeholder/);
	assert.throws(() => renderTemplate('<%= it.toString %>', {}), /Missing value for placeholder/);
});

test('renderTemplate passes text without tags through unchanged', () => {
	const xml = '<text:p>Kein Platzhalter, 5 $ {x} $5.</text:p>';
	assert.equal(renderTemplate(xml, {}), xml);
});

test('renderTemplate keeps whitespace around inline tags intact', () => {
	assert.equal(renderTemplate('<p>a <%= it.x %> b</p>', { x: 'X' }), '<p>a X b</p>');
});

test('renderTemplate supports recursive helper functions (resume bullet trees)', () => {
	const tpl =
		'<% function list(items) { %><text:list><% items.forEach(function (item) { %><text:list-item><text:p><%= item.text %></text:p><% if (item.items) { list(item.items) } %></text:list-item><% }) %></text:list><% } %><% list(it.items) %>';
	assert.equal(
		renderTemplate(tpl, {
			items: [{ text: 'a', items: [{ text: 'b' }] }, { text: 'c' }],
		}),
		'<text:list><text:list-item><text:p>a</text:p><text:list><text:list-item><text:p>b</text:p></text:list-item></text:list></text:list-item><text:list-item><text:p>c</text:p></text:list-item></text:list>',
	);
});
