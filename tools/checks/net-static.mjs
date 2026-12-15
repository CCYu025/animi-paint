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

function scanSource(source, extension) {
  const references = [];
  const textRendering = [];
  const lineAt = index => source.slice(0, index).split("\n").length;
  function add(value, index) {
    const host = urlHost(value);
    if (host) references.push({ host, line: lineAt(index) });
  }
  function forbidden(code, offset, pattern) {
    for (const match of code.matchAll(pattern)) textRendering.push({ token: match[0], line: lineAt(offset + match.index) });
  }

  function javascript(code, offset) {
    // Consume comments and regex literals before inspecting quoted strings.
    const tokens = /\/\*[\s\S]*?\*\/|\/\/[^\r\n]*|(?:^|[=(:,!;?{\[]|\breturn)\s*\/(?![/*\s])(?:\\[^\r\n]|\[(?:\\.|[^\]\\\r\n])*\]|[^/\\[\r\n])+\/[a-z]*|'(?:\\[\s\S]|[^'\\])*'|"(?:\\[\s\S]|[^"\\])*"|`(?:\\[\s\S]|[^`\\])*`/gm;
    let masked = "";
    let last = 0;
    for (const token of code.matchAll(tokens)) {
      masked += code.slice(last, token.index);
      last = token.index + token[0].length;
      const quote = token[0][0];
      if (quote === "'" || quote === '"' || quote === "`") {
        const content = token[0].slice(1, -1);
        add(content, offset + token.index + 1);
        // Also catch static computed properties, but leave prose strings alone.
        const left = code.slice(0, token.index).trimEnd();
        if (left.endsWith("[") && /^\s*\]/.test(code.slice(last)) &&
            (/^(?:fillText|strokeText|FontFace)$/.test(content) || content === "fonts" && /\bdocument\s*(?:\?\.)?\s*\[$/.test(left))) {
          textRendering.push({ token: content === "fonts" ? "document.fonts" : content, line: lineAt(offset + token.index) });
        }
        forbidden(content, offset + token.index + 1, /@font-face\b/gi);
        if (quote === "`") {
          for (const expression of content.matchAll(/(?<!\\)\$\{([^{}]*)\}/g)) {
            javascript(expression[1], offset + token.index + expression.index + 3);
          }
        }
      }
      masked += token[0].replace(/[^\r\n]/g, " ");
    }
    masked += code.slice(last);
    forbidden(masked, offset, /\b(?:fillText|strokeText|FontFace|document\s*\??\.\s*fonts)\b/g);
  }

  function css(code, offset) {
    const tokens = /\/\*[\s\S]*?\*\/|url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\)|"([^"]*)"|'([^']*)'/gi;
    for (const token of code.matchAll(tokens)) {
      const url = token.slice(1).find((group) => group !== undefined);
      if (url !== undefined) add(url, offset + token.index);
    }
    forbidden(code.replace(/\/\*[\s\S]*?\*\//g, comment => comment.replace(/[^\r\n]/g, " ")), offset, /@font-face\b/gi);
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
  return { references, textRendering };
}

export const externalReferences = (source, extension) => scanSource(source, extension).references;
export const textRenderingReferences = (source, extension) => scanSource(source, extension).textRendering;

export async function verifyStaticNetwork(root) {
  const references = [];
  const textRendering = [];
  let samples = 0;
  let failure;
  let file = "src";
  try {
    const files = ["index.html", ...await listFiles(root, "src")];
    for (file of files) {
      const source = await readFile(join(root, file), "utf8");
      samples++;
      const scanned = scanSource(source, extname(file));
      for (const reference of scanned.references) {
        references.push({ element: file, ...reference });
      }
      for (const violation of scanned.textRendering) textRendering.push({ element: file, ...violation });
    }
  } catch (error) {
    failure = { element: file, reason: error.code ?? error.message };
  }
  const value = references.length + textRendering.length;
  return { id: "V-NET", pass: samples > 0 && value === 0 && !failure, value,
    threshold: 0, detail: { samples, references, textRendering, failure } };
}
