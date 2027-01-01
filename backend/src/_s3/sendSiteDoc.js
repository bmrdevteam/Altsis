/**
 * 홈페이지를 바로 열 수 있는 HTML 문서로 보낸다. 앱의 화면은 이 응답에서 글만 읽어 떼어 놓은 틀에 그리고(pages/share/SharedSite.tsx),
 * 검색 로봇과 이 주소로 바로 온 사람은 문서 그대로 본다.
 *
 * 앱과 같은 출처에서 열리는 문서라 남이 쓴 스크립트가 돌면 보는 사람의 권한으로 움직인다. 그래서
 * - 스크립트가 없는 문서는 스크립트를 모두 막고,
 * - 스크립트가 있는 문서는 출처 없는 샌드박스에서 돌리며 밖으로 보내는 길을 막는다.
 * 허용하는 주소는 화면의 규칙(frontend/src/components/markdown/canvas/sandboxCsp.ts)과 같아야 한다.
 */
import { readFileBody } from "./sendFileBody.js";

const CDN = "https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://unpkg.com https://cdn.tailwindcss.com";
const EMBEDS = "https://www.youtube-nocookie.com/embed/ https://www.google.com/maps https://www.google.com/maps/";
const LOOKS = [
  "default-src 'none'",
  `style-src 'unsafe-inline' ${CDN} https://fonts.googleapis.com`,
  "img-src data: blob: https:",
  "media-src data: blob: https:",
  `font-src data: ${CDN} https://fonts.gstatic.com`,
  `frame-src ${EMBEDS}`,
  "form-action 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
];
const STILL_CSP = LOOKS.join("; ");
const LIVE_CSP = [
  ...LOOKS,
  `script-src 'unsafe-inline' 'unsafe-eval' blob: ${CDN}`,
  "worker-src blob:",
  "sandbox allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox",
].join("; ");

const SCRIPT_TAG = /<script[\s>]/i;
const ACTION = /\s(?:on[a-z]+\s*=|[a-z:]+\s*=\s*(?:["']\s*)?javascript:)/i;

/**
 * 스크립트가 있는 문서인가(화면의 isLiveSite와 같다). 못 알아본 스크립트는 STILL_CSP가 막는다.
 * 태그 하나(첫 ">"까지)씩 본다. 문서 전체를 정규식 하나로 보면 닫히지 않은 태그가 많은 문서에서 서버가 멈춘다.
 */
const isLive = (html) => {
  if (SCRIPT_TAG.test(html)) return true;
  const tag = /<[a-z]/gi;
  for (let open = tag.exec(html); open; open = tag.exec(html)) {
    const close = html.indexOf(">", open.index);
    const end = close < 0 ? html.length : close;
    if (ACTION.test(html.slice(open.index, end))) return true;
    tag.lastIndex = end;
  }
  return false;
};

export const siteDocCsp = (html) => (isLive(html) ? LIVE_CSP : STILL_CSP);

export const sendSiteDoc = async (res, key, { searchable }) => {
  const body = await readFileBody(res, key);
  if (body === null) return undefined;
  const html = body.toString("utf8");
  res.set("Content-Type", "text/html; charset=utf-8");
  res.set("Content-Security-Policy", siteDocCsp(html));
  res.set("X-Content-Type-Options", "nosniff");
  // 유튜브는 어느 사이트가 끼웠는지 알아야 튼다
  res.set("Referrer-Policy", "strict-origin-when-cross-origin");
  if (!searchable) res.set("X-Robots-Tag", "noindex, nofollow");
  // 앱의 화면도 이 표시를 읽어 제 주소를 검색에서 뺀다
  res.set("Access-Control-Expose-Headers", "X-Robots-Tag");
  // 끄거나 비공개로 돌리면 바로 닫혀야 한다
  res.set("Cache-Control", "private, no-store");
  return res.send(html);
};
