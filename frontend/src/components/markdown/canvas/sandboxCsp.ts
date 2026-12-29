/**
 * 글 안에서 실행하는 HTML(html-app·캔버스·Alter 웹 문서)에 끼우는 막는 규칙(CSP). 한곳에서만 정한다.
 *
 * iframe sandbox(same-origin 없음)는 부모 페이지를 읽지 못하게 하지만, 문서 안 스크립트가 밖으로 데이터를
 * 보내는 것(fetch·폼 전송·다른 페이지 열기)은 막지 않는다. 문서에 학생 정보가 들어 있으면(Alter가 만든 문서,
 * 남의 글이 섞인 캔버스) 그 글이 시킨 스크립트가 정보를 학교 밖으로 보낼 수 있다. 그래서 모든 srcdoc 문서는
 * 이 파일의 규칙을 문서 맨 앞에 달고 그린다.
 *
 * - LOCKED_DOC_CSP: Alter가 만든 문서. 문서 안 글·스타일·스크립트만 쓰고 바깥은 모두 막는다.
 * - EMBED_DOC_CSP: 사람이 글에 넣은 html-app·캔버스. 수업 자료가 쓰는 공개 라이브러리 CDN의 스크립트·스타일,
 *   구글 웹 글꼴, https 그림·영상은 불러온다. 밖으로 보내는 길(fetch·XHR·웹소켓·폼 전송)과 다른 페이지 끼우기는 막는다.
 *   스크립트가 있는 홈페이지를 읽는 칸(components/sitePage/siteLive.ts)도 이 규칙이다.
 * - siteDocCsp: 홈페이지를 고치는 칸과 스크립트 없는 홈페이지를 읽는 칸. 앱이 문서를 만지려고 같은 출처에서 그리므로(SITE_SANDBOX)
 *   스크립트를 모두 막는다. 끼우는 화면은 유튜브와 구글 지도만 연다(SITE_EMBEDS) — 내용은 그전에 cleanSite(components/sitePage)가 거른다.
 *
 * 남는 한계: 문서가 자기 iframe을 바깥 주소로 옮기는 것(location 바꾸기)은 CSP로 막을 수 없다.
 */

/** iframe sandbox 값도 같이 내보낸다: 실행 창은 sandbox와 CSP를 한곳에서 가져간다. */
export { CANVAS_IFRAME_SANDBOX } from "./canvasModel";

const CDN = ["https://cdn.jsdelivr.net", "https://cdnjs.cloudflare.com", "https://unpkg.com", "https://cdn.tailwindcss.com"];

export const LOCKED_DOC_CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "img-src data: blob:",
  "media-src data: blob:",
  "font-src data:",
  "connect-src 'none'",
  "frame-src 'none'",
  "worker-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
].join("; ");

export const EMBED_DOC_CSP = [
  "default-src 'none'",
  `script-src 'unsafe-inline' 'unsafe-eval' blob: ${CDN.join(" ")}`,
  `style-src 'unsafe-inline' ${CDN.join(" ")} https://fonts.googleapis.com`,
  "img-src data: blob: https:",
  "media-src data: blob: https:",
  `font-src data: ${CDN.join(" ")} https://fonts.gstatic.com`,
  "connect-src 'none'",
  "frame-src 'none'",
  "worker-src blob:",
  "form-action 'none'",
  "base-uri 'none'",
].join("; ");

/** 홈페이지 안에 끼우는 화면. 서버가 바로 보내는 문서의 규칙(backend/src/_s3/sendSiteDoc.js)도 같은 주소를 연다. */
export const SITE_EMBEDS = { video: "https://www.youtube-nocookie.com/embed/", map: "https://www.google.com/maps" } as const;

/** 올린 그림은 서버 주소에서 온다. 개발용 서버는 http라 따로 적는다. */
const serverOrigin = () => {
  const [origin] = /^https?:\/\/[^/]+/.exec(process.env.REACT_APP_SERVER_URL || "") || [""];
  return origin;
};

export const siteDocCsp = () =>
  [
    "default-src 'none'",
    `style-src 'unsafe-inline' ${CDN.join(" ")} https://fonts.googleapis.com`,
    `img-src data: blob: https: ${serverOrigin()}`.trim(),
    "media-src data: blob: https:",
    `font-src data: ${CDN.join(" ")} https://fonts.gstatic.com`,
    `frame-src ${SITE_EMBEDS.video} ${SITE_EMBEDS.map} ${SITE_EMBEDS.map}/`,
    "form-action 'none'",
    "base-uri 'none'",
  ].join("; ");

/**
 * 홈페이지 문서의 iframe sandbox. allow-scripts는 문서 안 스크립트가 아니라 사파리 때문에 넣는다:
 * 없으면 앱이 이 문서에 단 이벤트(누르기·글쓰기)까지 오지 않는다. 문서 안 스크립트는 siteDocCsp가 막는다.
 */
export const SITE_SANDBOX = "allow-same-origin allow-scripts allow-modals";

/** 문서 맨 앞(앞쪽 주석·doctype 바로 뒤)에 규칙을 끼운다. 첫 요소라 문서가 앞질러 풀 수 없고, 문서가 단 다른 규칙과 겹치면 둘 다 지켜진다. */
const LEADING = /^(?:\s|<!--[\s\S]*?-->)*(?:<!doctype[^>]*>)?/i;
/** 문서 맨 앞(앞쪽 주석·doctype 바로 뒤)에 조각을 끼운다. 나중에 끼운 것이 더 앞에 온다. */
export const atDocStart = (html: string, piece: string) => {
  const source = String(html || "");
  const lead = LEADING.exec(source)?.[0] || "";
  return `${lead}${piece}${source.slice(lead.length)}`;
};
export const withCsp = (html: string, csp: string) =>
  atDocStart(html, `<meta http-equiv="Content-Security-Policy" content="${csp}">`);

/** 사람이 글에 넣은 html-app·캔버스 문서. */
export const lockEmbedDoc = (html: string) => withCsp(html, EMBED_DOC_CSP);
