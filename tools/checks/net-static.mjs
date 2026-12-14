import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { listFiles } from "./files.mjs";

const local = new Set(["127.0.0.1", "localhost"]);
const urlPrefix = /^\s*((?:https?:)?\/\/[^\s"'\x60<>)\\]+)/i;

function urlHost(value) {
  const match = value.match(urlPrefix);
  if (!match) return;
  try {
    const host = new URL(match[1], "http://localhost").hostname;
    if (!local.has(host)) return host;
  } catch {
    return;
  }
}

export function externalReferences(source, extension) {
  const matches = [];
  function add(value, index) {
    const host = urlHost(value);
    if (host) matches.push({ host, line: source.slice(0, index).split("\n").length });
  }

  function javascript(code, offset) {
    // Consume comments and regex literals before inspecting quoted strings.
    const tokens = /\/\*[\s\S]*?\*\/|\/\/[^\r\n]*|(?:^|[=(:,!;?{\[]|\breturn)\s*\/(?![/*\s])(?:\\[^\r\n]|\[(?:\\.|[^\]\\\r\n])*\]|[^/\\[\r\n])+\/[a-z]*|'(?:\\[\s\S]|[^'\\])*'|"(?:\\[\s\S]|[^"\\])*"|`(?:\\[\s\S]|[^`\\])*`/gm;
    for (const token of code.matchAll(tokens)) {
      const quote = token[0][0];
      if (quote === "'" || quote === '"' || quote === "`") {
        const content = token[0].slice(1, -1);
        add(content, offset + token.index + 1);
        if (quote === "`") {
          for (const expression of content.matchAll(/(?<!\\)\$\{([^{}]*)\}/g)) {
            javascript(expression[1], offset + token.index + expression.index + 3);
          }
        }
      }
    }
  }

  function css(code, offset) {
    const tokens = /\/\*[\s\S]*?\*\/|url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\)|"([^"]*)"|'([^']*)'/gi;
    for (const token of code.matchAll(tokens)) {
      const url = token.slice(1).find((group) => group !== undefined);
      if (url !== undefined) add(url, offset + token.index);
    }
  }

  if ([".html", ".htm", ".svg"].includes(extension)) {
    const tags = /<!--[\s\S]*?-->|<(script|style)\b((?:"[^"]*"|'[^']*'|[^'">])*)>([\s\S]*?)<\/\1\s*>|<[\w:-]+((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;
    for (const tag of source.matchAll(tags)) {
      const [, type, opening, content, generic] = tag;
      const attributes = opening ?? generic;
      if (attributes === undefined) continue;
      const attributeOffset = tag.index + tag[0].match(/^<[\w:-]+/)[0].length;
      for (const attribute of attributes.matchAll(/\s([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
        const name = attribute[1].toLowerCase();
        const value = attribute[2] ?? attribute[3] ?? attribute[4];
        const offset = attributeOffset + attribute.index;
        if (name === "style") css(value, offset);
        else if (name.startsWith("on")) javascript(value, offset);
        else if (name === "srcset") {
          for (const candidate of value.split(",")) add(candidate, offset);
        } else {
          add(value, offset);
        }
      }
      if (type) {
        const offset = attributeOffset + opening.length + 1;
        if (type.toLowerCase() === "script") javascript(content, offset);
        else css(content, offset);
      }
    }
  } else if (extension === ".css") {
    css(source, 0);
  } else {
    javascript(source, 0);
  }
  return matches;
}

export async function verifyStaticNetwork(root) {
  const references = [];
  let samples = 0;
  let failure;
  let file = "src";
  try {
    const files = ["index.html", ...await listFiles(root, "src")];
    for (file of files) {
      const source = await readFile(join(root, file), "utf8");
      samples++;
      for (const reference of externalReferences(source, extname(file))) {
        references.push({ element: file, ...reference });
      }
    }
  } catch (error) {
    failure = { element: file, reason: error.code ?? error.message };
  }
  return { id: "V-NET", pass: samples > 0 && references.length === 0 && !failure, value: references.length,
    threshold: 0, detail: { samples, references, failure } };
}
