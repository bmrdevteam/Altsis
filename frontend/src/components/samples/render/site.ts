import type { TLook } from "../looks";
import type { TItem, TSiteBlock, TSiteContent } from "../types";
import { artSvg } from "./art";
import { siteCss } from "./siteCss";

const FONTS = "https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;700;900&family=Noto+Serif+KR:wght@400;700&display=swap";

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const lines = (text: string) => escape(text).replace(/\n/g, "<br>");
const join = <T,>(items: T[], draw: (item: T) => string) => items.map(draw).join("\n");
const head = (kicker: string, title: string) => `<div class="head"><p class="kicker">${escape(kicker)}</p><h2>${lines(title)}</h2></div>`;
const card = ({ title, text }: TItem) => `<div><h3>${escape(title)}</h3><p>${lines(text)}</p></div>`;
const button = (text: string, kind = "go") => `<a class="${kind}" href="#">${escape(text)}</a>`;

const draw = (block: TSiteBlock, look: TLook, id: string): string => {
  switch (block.kind) {
    case "hero":
      return `<section class="cover" id="${id}">${artSvg(look)}
<p class="kicker">${escape(block.kicker)}</p>
<h1>${lines(block.title)}</h1>
<p class="lead">${lines(block.text)}</p>
${block.go ? `<div class="buttons">${button(block.go)}${block.more ? button(block.more, "more") : ""}</div>` : ""}</section>`;
    case "figures":
      return `<section id="${id}"><div class="figures">
${join(block.items, ({ value, label }) => `<div><strong>${escape(value)}</strong><span>${escape(label)}</span></div>`)}
</div></section>`;
    case "cards":
      return `<section id="${id}">${head(block.kicker, block.title)}
<div class="cards">
${join(block.items, card)}
</div></section>`;
    case "story":
      return `<section class="story${block.flip ? " flip" : ""}" id="${id}"><div>${head(block.kicker, block.title)}
${join(block.text, (text) => `<p>${lines(text)}</p>`)}</div>
<div class="photo">${escape(block.photo)}</div></section>`;
    case "steps":
      return `<section id="${id}">${head(block.kicker, block.title)}
<ol class="steps">
${join(block.items, ({ when, title, text }) => `<li><b>${escape(when)}</b><div><h3>${escape(title)}</h3><p>${lines(text)}</p></div></li>`)}
</ol></section>`;
    case "gallery":
      return `<section id="${id}">${head(block.kicker, block.title)}
<div class="gallery">
${join(block.items, ({ title, text }) => `<div><div class="photo">사진</div><h3>${escape(title)}</h3><p>${lines(text)}</p></div>`)}
</div></section>`;
    case "faq":
      return `<section id="${id}">${head(block.kicker, block.title)}
<div>
${block.items.map(({ q, a }, i) => `<details${i ? "" : " open"}><summary>${escape(q)}</summary><p>${lines(a)}</p></details>`).join("\n")}
</div></section>`;
    case "facts":
      return `<section id="${id}">${head(block.kicker, block.title)}
<table><tbody>
${join(block.rows, ([label, value]) => `<tr><th>${escape(label)}</th><td>${lines(value)}</td></tr>`)}
</tbody></table></section>`;
    case "quote":
      return `<section class="quote" id="${id}"><blockquote>${lines(block.text)}</blockquote><p>${escape(block.by)}</p></section>`;
    case "app":
      return `<section class="app" id="${id}">${block.html}</section>`;
    default:
      return `<section class="call" id="${id}"><h2>${lines(block.title)}</h2><p>${lines(block.text)}</p><div class="buttons">${button(block.go)}</div></section>`;
  }
};

/** 내용에 스타일을 입힌 홈페이지 문서 한 장 */
export const drawSite = ({ name, menu, blocks, foot, css = "", script }: TSiteContent, look: TLook): string => {
  const nav = menu.length ? `<nav>${menu.map(([label, target]) => `<a href="#part-${target}">${escape(label)}</a>`).join("")}</nav>` : "";
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(name)}</title>
<link rel="stylesheet" href="${escape(FONTS)}">
<style>${siteCss(look)}${css}</style>
</head>
<body>
<header class="bar"><strong>${escape(name)}</strong>${nav}</header>
${blocks.map((block, i) => draw(block, look, `part-${i}`)).join("\n")}
<footer>${lines(foot)}</footer>
${script ? `<script>${script}</script>\n` : ""}</body>
</html>`;
};
