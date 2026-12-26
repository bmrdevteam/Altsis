import { FACES, TFaceId } from "../faces";
import { LOOKS, TLookId } from "../looks";
import type { TSiteLook } from "components/sitePage/siteLook";
import type { TItem, TSiteBlock, TSiteContent } from "../types";
import { artSvg } from "./art";
import { faceCss, siteCss } from "./siteCss";

export type TSiteStyleId = TLookId | TFaceId;
const isFace = (id: TSiteStyleId): id is TFaceId => id in FACES;
export const fontsUrl = (fonts: string) => `https://fonts.googleapis.com/css2?family=${fonts}&display=swap`;
/** 홈페이지에 입힐 것: 짜임(css)·글꼴·첫머리의 그림 */
export const siteLook = (id: TSiteStyleId): TSiteLook => {
  if (isFace(id)) return { id, css: faceCss(FACES[id]), fonts: fontsUrl(FACES[id].fonts), art: FACES[id].art };
  return { id, css: siteCss(LOOKS[id]), fonts: fontsUrl("Noto+Sans+KR:wght@400;700;900&family=Noto+Serif+KR:wght@400;700"), art: artSvg(LOOKS[id]) };
};

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const siteLines = (text: string) => escape(text).replace(/\n/g, "<br>");
const join = <T,>(items: T[], draw: (item: T) => string) => items.map(draw).join("\n");
const head = (kicker: string, title: string) => `<div class="head"><p class="kicker">${escape(kicker)}</p><h2>${siteLines(title)}</h2></div>`;
const card = ({ title, text }: TItem) => `<div><h3>${escape(title)}</h3><p>${siteLines(text)}</p></div>`;
const button = (text: string, href: string, kind = "go") => `<a class="${kind}" href="${href}">${escape(text)}</a>`;

/**
 * 단추와 낱말(앞 두 글자)이 가장 많이 같은 메뉴의 구역. 「일정 보기」는 메뉴 「일정과 장소」로 간다.
 * 맨 끝 낱말은 「보기」처럼 어디에나 붙는 말일 때가 많아 반만 센다. 같은 것이 없으면 맨 위라 선생님이 주소를 건다.
 */
const stems = (text: string) => text.split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 1).map((word) => word.slice(0, 2));
export const buttonTarget = (menu: TSiteContent["menu"]) => (text: string) => {
  const said = stems(text);
  const score = (label: string) => {
    const names = stems(label);
    return said.reduce((sum, stem, i) => sum + (names.includes(stem) ? (said.length > 1 && i === said.length - 1 ? 0.5 : 1) : 0), 0);
  };
  const best = Math.max(0, ...menu.map(([label]) => score(label)));
  const found = best ? menu.find(([label]) => score(label) === best) : undefined;
  return found ? `#part-${found[1]}` : "#";
};

/** 구역 하나 */
export const drawBlock = (block: TSiteBlock, art: string, id: string, target: (text: string) => string = () => "#"): string => {
  switch (block.kind) {
    case "hero":
      return `<section class="cover" id="${id}">${art}
<p class="kicker">${escape(block.kicker)}</p>
<h1>${siteLines(block.title)}</h1>
<p class="lead">${siteLines(block.text)}</p>
${block.go ? `<div class="buttons">${button(block.go, target(block.go))}${block.more ? button(block.more, target(block.more), "more") : ""}</div>` : ""}</section>`;
    case "figures":
      return `<section class="numbers" id="${id}"><div class="figures">
${join(block.items, ({ value, label }) => `<div><strong>${escape(value)}</strong><span>${escape(label)}</span></div>`)}
</div></section>`;
    case "cards":
      return `<section class="group" id="${id}">${head(block.kicker, block.title)}
<div class="cards">
${join(block.items, card)}
</div></section>`;
    case "story":
      return `<section class="story${block.flip ? " flip" : ""}" id="${id}"><div>${head(block.kicker, block.title)}
${join(block.text, (text) => `<p>${siteLines(text)}</p>`)}</div>
<div class="photo">${escape(block.photo)}</div></section>`;
    case "steps":
      return `<section class="course" id="${id}">${head(block.kicker, block.title)}
<ol class="steps">
${join(block.items, ({ when, title, text }) => `<li><b>${escape(when)}</b><div><h3>${escape(title)}</h3><p>${siteLines(text)}</p></div></li>`)}
</ol></section>`;
    case "gallery":
      return `<section class="photos" id="${id}">${head(block.kicker, block.title)}
<div class="gallery">
${join(block.items, ({ title, text }) => `<div><div class="photo">사진</div><h3>${escape(title)}</h3><p>${siteLines(text)}</p></div>`)}
</div></section>`;
    case "faq":
      return `<section class="ask" id="${id}">${head(block.kicker, block.title)}
<div>
${block.items.map(({ q, a }, i) => `<details${i ? "" : " open"}><summary>${escape(q)}</summary><p>${siteLines(a)}</p></details>`).join("\n")}
</div></section>`;
    case "facts":
      return `<section class="info" id="${id}">${head(block.kicker, block.title)}
<table><tbody>
${join(block.rows, ([label, value]) => `<tr><th>${escape(label)}</th><td>${siteLines(value)}</td></tr>`)}
</tbody></table></section>`;
    case "quote":
      return `<section class="quote" id="${id}"><blockquote>${siteLines(block.text)}</blockquote><p>${escape(block.by)}</p></section>`;
    default:
      return `<section class="call" id="${id}"><h2>${siteLines(block.title)}</h2><p>${siteLines(block.text)}</p><div class="buttons">${button(block.go, target(block.go))}</div></section>`;
  }
};

/** 내용에 스타일을 입힌 홈페이지 문서 한 장 */
export const drawSite = ({ name, menu, blocks, foot }: TSiteContent, styleId: TSiteStyleId): string => {
  const { css, fonts, art } = siteLook(styleId);
  const nav = menu.length ? `<nav>${menu.map(([label, target]) => `<a href="#part-${target}">${escape(label)}</a>`).join("")}</nav>` : "";
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(name)}</title>
<link rel="stylesheet" href="${escape(fonts)}">
<style data-look="${styleId}">${css}</style>
</head>
<body>
<header class="bar"><strong>${escape(name)}</strong>${nav}</header>
${blocks.map((block, i) => drawBlock(block, art, `part-${i}`, buttonTarget(menu))).join("\n")}
<footer>${siteLines(foot)}</footer>
</body>
</html>`;
};
