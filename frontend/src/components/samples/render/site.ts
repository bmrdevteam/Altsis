import { FACES, TFaceId } from "../faces";
import { LOOKS, TLookId } from "../looks";
import type { TSiteLook } from "components/sitePage/siteLook";
import type { TSitePhotos } from "../sitePhotos";
import type { TItem, TSiteBlock, TSiteContent, TSitePhoto } from "../types";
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

const NO_PHOTOS: TSitePhotos = new Map();
/** 찾은 그림이 있으면 그 그림, 없으면 선생님이 넣을 자리. 모양을 요소에 적어, 전에 만들어 둔 홈페이지에 넣어도 자리에 맞게 잘린다. */
const photo = ({ picture, find = "" }: TSitePhoto, label: string, photos: TSitePhotos) => {
  const src = picture && photos.get(picture);
  if (!src) return `<div class="photo">${escape(label)}</div>`;
  return `<img class="photo" style="width: 100%; aspect-ratio: 3 / 2; padding: 0; object-fit: cover;" src="${escape(src)}" alt="${escape(find)}">`;
};

const stems = (text: string) => text.split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 1).map((word) => word.slice(0, 2));
/** 같은 낱말(앞 두 글자)의 수. 맨 끝 낱말은 「보기」처럼 어디에나 붙는 말일 때가 많아 반만 센다. */
export const likeness = (text: string, label: string): number => {
  const [said, names] = [stems(text), stems(label)];
  return said.reduce((sum, stem, i) => sum + (names.includes(stem) ? (said.length > 1 && i === said.length - 1 ? 0.5 : 1) : 0), 0);
};
/** 이름과 주소 */
export type TSiteLink = readonly [label: string, href: string];
/** 단추와 가장 닮은 메뉴의 주소. 「일정 보기」는 메뉴 「일정과 장소」로 간다. 닮은 것이 없으면 맨 위라 선생님이 주소를 건다. */
export const buttonTarget = (menu: readonly TSiteLink[]) => (text: string) => {
  const best = Math.max(0, ...menu.map(([label]) => likeness(text, label)));
  return (best && menu.find(([label]) => likeness(text, label) === best)?.[1]) || "#";
};

/** 구역 하나 */
export const drawBlock = (block: TSiteBlock, art: string, id: string, target: (text: string) => string = () => "#", photos = NO_PHOTOS): string => {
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
${photo(block, block.photo, photos)}</section>`;
    case "steps":
      return `<section class="course" id="${id}">${head(block.kicker, block.title)}
<ol class="steps">
${join(block.items, ({ when, title, text }) => `<li><b>${escape(when)}</b><div><h3>${escape(title)}</h3><p>${siteLines(text)}</p></div></li>`)}
</ol></section>`;
    case "gallery":
      return `<section class="photos" id="${id}">${head(block.kicker, block.title)}
<div class="gallery">
${join(block.items, (item) => `<div>${photo(item, "사진", photos)}<h3>${escape(item.title)}</h3><p>${siteLines(item.text)}</p></div>`)}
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
export const drawSite = ({ name, menu, blocks, foot }: TSiteContent, styleId: TSiteStyleId, photos = NO_PHOTOS): string => {
  const { css, fonts, art } = siteLook(styleId);
  const links = menu.map(([label, target]): TSiteLink => [label, `#part-${target}`]);
  /** 단추가 제 구역으로 가면 눌러도 그대로라 뺀다 */
  const targetFrom = (id: string) => buttonTarget(links.filter(([, href]) => href !== `#${id}`));
  const nav = links.length ? `<nav>${links.map(([label, href]) => `<a href="${href}">${escape(label)}</a>`).join("")}</nav>` : "";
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
${blocks.map((block, i) => drawBlock(block, art, `part-${i}`, targetFrom(`part-${i}`), photos)).join("\n")}
<footer>${siteLines(foot)}</footer>
</body>
</html>`;
};
