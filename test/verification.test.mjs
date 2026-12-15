import assert from "node:assert/strict";
import { test } from "node:test";
import { externalReferences, textRenderingReferences } from "../tools/checks/net-static.mjs";

test("static network scan finds delayed and protocol-relative URLs while skipping comments and loopback", () => {
  const code = [
    '// fetch("https://comment.example/img.png");',
    '/* "\x2f\x2fblock.example/img.png" */',
    'const pattern = /["\x27]/;',
    'fetch("http://127.0.0.1:5178/foo");',
    'fetch("//localhost/foo");',
    'setTimeout(() => fetch("https://outside.example/frame"), 5000);',
    'const path = `//cdn.example/${name}.png`;',
    'const text = "https://localhost.external.example/";',
    'const noop = "some unrelated // prose";',
  ].join("\n");
  assert.deepEqual(externalReferences(code, ".mjs"), [
    { host: "outside.example", line: 6 },
    { host: "cdn.example", line: 7 },
    { host: "localhost.external.example", line: 8 },
  ]);
});

test("static network scan finds HTML attributes and inline styles or scripts", () => {
  const html = [
    '<!-- <script src="https://comment.example"></script> -->',
    '<img src=//images.example/one.png srcset="local.png 1x, https://large.example/two.png 2x">',
    '<style>/* url(//comment.example) */ .bg { background: url(//css.example/img.png) }</style>',
    '<script>fetch(`https://script.example/${file}`);</script>',
  ].join("\n");
  assert.deepEqual(externalReferences(html, ".html"), [
    { host: "images.example", line: 2 },
    { host: "large.example", line: 2 },
    { host: "css.example", line: 3 },
    { host: "script.example", line: 4 },
  ]);
});

test("static runtime scan bans Canvas text and font APIs but ignores comments and prose", () => {
  const html = [
    '<!-- <script>ctx.strokeText("comment", 0, 0)</script> -->',
    '<style>/* @font-face */ @font-face { font-family: Kai; src: url(local.ttf) }</style>',
    '<script>new FontFace("Kai", bytes); document.fonts.add(font);</script>',
    '<button onclick="ctx.fillText(\'ink\', 0, 0)">label</button>',
    '<script>const prose = "strokeText and FontFace"; ctx["strokeText"]("aux", 0, 0)</script>',
  ].join("\n");
  assert.deepEqual(textRenderingReferences(html, ".html"), [
    { token: "@font-face", line: 2 }, { token: "FontFace", line: 3 }, { token: "document.fonts", line: 3 },
    { token: "fillText", line: 4 }, { token: "strokeText", line: 5 },
  ]);
  assert.deepEqual(textRenderingReferences('/* ctx.fillText() */\nwindow.document?.["fonts"].add(face);', ".mjs"),
    [{ token: "document.fonts", line: 2 }]);
});
