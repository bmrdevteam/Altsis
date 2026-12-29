/**
 * 홈페이지와 글의 첫 화면을 그린다. SVG 그림 안에 담아 그리므로 스크립트가 돌지 않고 바깥 주소도 부르지 않는다.
 * 남이 만든 문서라 그전에 cleanSite로 한 번 거른다.
 */
import { flatHtml } from "components/sitePage/markdownSite";
import { cleanSite, tidySite } from "components/sitePage/sitePage";
import { blank, HEIGHT, isPlain, WIDTH } from "./imageThumb";

/** 홈페이지는 컴퓨터 너비로, 글은 종이 너비로 본 모습 */
const SITE_WIDTH = 1120;
const PAPER_WIDTH = 560;
/** 첫 화면에 보일 만큼만 그린다 */
const MAX_TEXT = 6000;
/** 그림이 많이 든 문서는 주소 하나로 만들기에 너무 크다 */
const MAX_LENGTH = 8 * 1024 * 1024;

// 그림의 내용이라 앱의 테마 색을 쓰지 않는다(흰 종이).
const PAPER_CSS = `
body { margin: 0; padding: 36px 44px; background: white; color: black; font: 15px/1.65 sans-serif; word-break: keep-all; overflow-wrap: anywhere; }
h1 { margin: 0 0 12px; font-size: 26px; line-height: 1.3; }
h2 { margin: 16px 0 8px; font-size: 21px; line-height: 1.3; }
h3, h4, h5, h6 { margin: 12px 0 6px; font-size: 17px; }
p, ul, ol, table { margin: 0 0 10px; }
ul, ol { padding-left: 1.4em; }
img { max-width: 100%; }
table { width: 100%; border-collapse: collapse; }
th, td { padding: 5px 8px; border: 1px solid silver; text-align: left; }
pre { margin: 0; font: inherit; white-space: pre-wrap; }
`;
/** SVG 안에서는 html이 저절로 화면을 채우지 않는다 */
const FILL = "<style>html{display:block;height:100%;overflow:hidden}body{display:block;min-height:100%;box-sizing:border-box}</style>";

const paper = (body: string) => `<html><head><style>${PAPER_CSS}</style></head><body>${body}</body></html>`;
const escaped = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;");

export const siteSvg = (html: string, width: number): string => {
  const doc = new DOMParser().parseFromString(cleanSite(tidySite(html)), "text/html");
  doc.head.insertAdjacentHTML("afterbegin", FILL);
  // eslint-disable-next-line no-control-regex -- XML에 쓸 수 없는 글자
  const page = new XMLSerializer().serializeToString(doc.documentElement).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "");
  const height = (width * HEIGHT) / WIDTH;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject width="100%" height="100%">${page}</foreignObject></svg>`;
};

const draw = async (html: string, width: number): Promise<HTMLCanvasElement | null> => {
  if (html.length > MAX_LENGTH) return null;
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(siteSvg(html, width))}`;
  await image.decode();
  const { canvas, context } = blank();
  context.drawImage(image, 0, 0, WIDTH, HEIGHT);
  return isPlain(canvas) ? null : canvas;
};

export const drawSite = (html: string) => draw(html, SITE_WIDTH);
export const drawHtml = (html: string) => draw(paper(html), PAPER_WIDTH);
export const drawText = (text: string) => drawHtml(`<pre>${escaped(text.slice(0, MAX_TEXT))}</pre>`);
export const drawMarkdown = (text: string) => drawHtml(flatHtml(text));
