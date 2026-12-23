import { renderFooter, renderHeader } from "./chrome.js";
import { renderHome } from "./home.js";

const slots = { home: renderHome, header: renderHeader, footer: renderFooter };

export function prerender() {
  return {
    name: "prerender",
    transformIndexHtml: {
      order: "pre",
      handler: (html) => html.replace(/<!--(home|header|footer)-->/g, (_, slot) => slots[slot]()),
    },
  };
}
