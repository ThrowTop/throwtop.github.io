import { createHighlighter } from "shiki";

const codeBlock = /<pre data-lang="([^"]+)"(?: data-mark="([\d,]+)")?>\n?([\s\S]*?)<\/pre>/g;

const disasm = {
  name: "disasm",
  scopeName: "source.disasm",
  patterns: [
    { match: "\\b[0-9A-F]{8}\\b", name: "punctuation" },
    { match: "(?<![\\w.])[0-9A-F]{2}(?=\\s)", name: "constant.numeric" },
    { match: "\\b[A-Z]+\\b", name: "keyword" },
  ],
};

const idaTheme = {
  name: "ida",
  type: "dark",
  colors: { "editor.foreground": "#dcdcdc", "editor.background": "#232323" },
  settings: [
    { scope: ["keyword", "storage.type", "storage.modifier", "constant.numeric"], settings: { foreground: "#c39af0" } },
    { scope: ["entity.name.type", "storage.type.built-in", "support.type"], settings: { foreground: "#e5c07b" } },
    { scope: ["punctuation", "keyword.operator"], settings: { foreground: "#9c9c9c" } },
    { scope: ["comment", "punctuation.definition.comment"], settings: { foreground: "#9fd8ae" } },
  ],
};

const win32Types = {
  name: "win32-types",
  scopeName: "win32.types.injection",
  injectTo: ["source.c"],
  injectionSelector: "L:source.c -comment -string",
  patterns: [{ match: "\\b[A-Z][A-Z0-9_]+\\b(?=\\s+[A-Za-z_])", name: "support.type" }],
};

const highlighter = createHighlighter({ langs: [win32Types, "c", disasm], themes: [idaTheme] });

export function highlightCode() {
  return {
    name: "highlight-code",
    transformIndexHtml: {
      order: "pre",
      async handler(html) {
        const { codeToHtml } = await highlighter;
        return html.replace(codeBlock, (_, lang, mark = "", code) => {
          const marked = mark.split(",").map(Number);
          return codeToHtml(code.trimEnd(), {
            lang,
            theme: "ida",
            transformers: [{
              line(node, number) { if (marked.includes(number)) this.addClassToHast(node, "marked"); },
            }],
          });
        });
      },
    },
  };
}
