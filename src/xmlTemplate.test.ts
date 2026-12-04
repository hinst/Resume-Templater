import { strict as assert } from "node:assert";
import { test } from "node:test";
import { escapeXml, renderTemplate } from "./xmlTemplate.js";

test("escapeXml escapes all five XML special characters", () => {
	assert.equal(escapeXml(`&<>"'`), "&amp;&lt;&gt;&quot;&apos;");
});

test("escapeXml leaves plain text and unicode untouched", () => {
	assert.equal(escapeXml("Müller — café 日本"), "Müller — café 日本");
});

test("escapeXml escapes ampersands exactly once", () => {
	assert.equal(escapeXml("A &amp; B"), "A &amp;amp; B");
});

test("renderTemplate substitutes multiple and repeated placeholders", () => {
	assert.equal(
		renderTemplate("<p>${a} ${b} ${a}</p>", { a: "X", b: "Y" }),
		"<p>X Y X</p>",
	);
});

test("renderTemplate escapes values for text and attribute contexts", () => {
	assert.equal(
		renderTemplate('<a href="${url}">${label}</a>', {
			url: "https://x.dev/?a=1&b=2",
			label: `R&D "team"`,
		}),
		`<a href="https://x.dev/?a=1&amp;b=2">R&amp;D &quot;team&quot;</a>`,
	);
});

test("renderTemplate converts newlines to <text:line-break/>", () => {
	assert.equal(
		renderTemplate("<p>${body}</p>", { body: "one\r\ntwo\rthree\nfour" }),
		"<p>one<text:line-break/>two<text:line-break/>three<text:line-break/>four</p>",
	);
});

test("renderTemplate escapes before inserting line breaks", () => {
	assert.equal(
		renderTemplate("${x}", { x: "a<b\nc" }),
		"a&lt;b<text:line-break/>c",
	);
});

test("renderTemplate output is not re-scanned for placeholders", () => {
	assert.equal(renderTemplate("${x}", { x: "${y}" }), "${y}");
});

test("renderTemplate throws on missing keys", () => {
	assert.throws(
		() => renderTemplate("${missing}", {}),
		/Missing value for placeholder/,
	);
});

test("renderTemplate ignores extra data keys", () => {
	assert.equal(renderTemplate("${a}", { a: "1", unused: "2" }), "1");
});

test("renderTemplate throws on unclosed placeholder", () => {
	assert.throws(
		() => renderTemplate("hello ${name", { name: "X" }),
		/Malformed placeholder/,
	);
});

test("renderTemplate throws on malformed keys", () => {
	assert.throws(() => renderTemplate("${}", {}), /Malformed placeholder key/);
	assert.throws(
		() => renderTemplate("${a b}", {}),
		/Malformed placeholder key/,
	);
	assert.throws(
		() => renderTemplate("${a<b}", {}),
		/Malformed placeholder key/,
	);
});

test("renderTemplate does not resolve inherited object properties", () => {
	assert.throws(
		() => renderTemplate("${constructor}", {}),
		/Missing value for placeholder/,
	);
	assert.throws(
		() => renderTemplate("${toString}", {}),
		/Missing value for placeholder/,
	);
});

test("renderTemplate passes text without placeholders through unchanged", () => {
	const xml = "<text:p>Kein Platzhalter, 5 $ {x} $5.</text:p>";
	assert.equal(renderTemplate(xml, {}), xml);
});
