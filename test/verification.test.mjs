import assert from "node:assert/strict";
import { test } from "node:test";
import { externalReferences } from "../tools/checks/net-static.mjs";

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
