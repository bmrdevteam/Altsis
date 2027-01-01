/**
 * 홈페이지 문서의 스크립트. 읽는 화면에서만, 앱과 떼어 놓은 iframe(출처 없음)에서 돈다. 앱의 자료·쿠키에 닿지 못하고
 * 밖으로 요청을 보내지도 못한다(EMBED_DOC_CSP, 글에 넣는 캔버스와 같은 규칙).
 */
import i18n from "i18n";
import { atDocStart, lockEmbedDoc } from "components/markdown/canvas/sandboxCsp";
import { linkEmbeds } from "./siteEmbed";

/** allow-same-origin을 넣지 않는다. 폼은 제출 이벤트가 와야 해서 열고, 보내는 것은 규칙(form-action)이 막는다. */
export const LIVE_SANDBOX = "allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox";
export const PRINT_MESSAGE = "altsis-site-print";
/** 문서 안에서 앱의 주소(/로 시작)를 눌렀다고 앱에 알리는 글의 이름. 듣는 화면(첫 페이지)이 정해 둔 자리만 연다. */
export const SITE_GO = "altsisSiteGo";

const SCRIPT_URL = /^\s*javascript:/i;

const SCRIPT_TAG = /<script[\s>]/i;
const ACTION = /\s(?:on[a-z]+\s*=|[a-z:]+\s*=\s*(?:["']\s*)?javascript:)/i;

/** 스크립트가 있어 떼어 놓고 돌려야 하는 문서인가. 서버의 isLive(backend/src/_s3/sendSiteDoc.js)와 같다: 태그 하나(첫 ">"까지)씩 본다. */
export const isLiveSite = (html: string): boolean => {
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

/**
 * 떼어 놓은 iframe에서 달라지는 것을 메운다.
 * - 저장소(localStorage·sessionStorage)는 읽기만 해도 오류라, 보는 동안만 기억하는 것으로 바꾼다.
 * - 문서 안 링크(#)는 앱의 주소로 풀려 앱이 열리므로 직접 옮기고, 바깥 링크는 새 창으로 연다.
 *   쪽이 여럿이면 그 자리가 든 쪽을 펼친다(sitePages.ts와 같은 표시). 앱의 주소(/로 시작)는 앱에 알리기만 한다.
 */
const HELPER = `<script>(() => {
  const memory = () => {
    const held = new Map();
    return {
      getItem: (key) => (held.has(String(key)) ? held.get(String(key)) : null),
      setItem: (key, value) => void held.set(String(key), String(value)),
      removeItem: (key) => void held.delete(String(key)),
      clear: () => held.clear(),
      key: (index) => [...held.keys()][index] ?? null,
      get length() { return held.size; },
    };
  };
  for (const name of ["localStorage", "sessionStorage"]) {
    try { window[name].length; } catch { Object.defineProperty(window, name, { value: memory(), configurable: true }); }
  }
  addEventListener("click", (event) => {
    const anchor = event.target instanceof Element && event.target.closest("a[href]");
    if (!anchor || event.defaultPrevented) return;
    const href = anchor.getAttribute("href");
    if (/^(?:https?|mailto|tel):/i.test(href)) {
      anchor.target = "_blank";
      anchor.rel = "noopener";
    } else if (!/^javascript:/i.test(href)) {
      event.preventDefault();
      if (href === "#" || href === "#top") scrollTo({ top: 0 });
      else if (href[0] === "#") {
        const target = document.getElementById(decodeURIComponent(href.slice(1)));
        const page = target?.closest("main[data-page]");
        if (page) document.querySelectorAll("main[data-page]").forEach((one) => one.toggleAttribute("data-here", one === page));
        if (target && target === page) scrollTo({ top: 0 });
        else target?.scrollIntoView();
      } else if (/^\\/[^/]/.test(href)) parent.postMessage({ ${SITE_GO}: href }, "*");
    }
  });
  addEventListener("message", (event) => {
    if (event.source === parent && event.data === "${PRINT_MESSAGE}") print();
  });
  document.currentScript.remove();
})();</script>`;

/** 떼어 놓은 iframe에 그릴 문서 */
export const liveSite = (html: string): string => {
  const words = { video: i18n.t("editor:site.embed.video"), map: i18n.t("editor:site.embed.map") };
  return lockEmbedDoc(atDocStart(linkEmbeds(html, words), HELPER));
};

/* ── 고치는 칸에서는 멈춰 둔다 ── */

const HELD = "data-gx-live-";

/** 요소에 달린 동작(onclick·javascript:)을 돌지 않는 표시로 바꾼다. 글을 고친 요소를 되적을 때 releaseLive로 되돌린다. */
export const holdLive = (html: string): string => {
  if (!isLiveSite(html)) return html;
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("*").forEach((element) =>
    Array.from(element.attributes).forEach(({ name, value }) => {
      if (name.startsWith(HELD) || (!/^on/i.test(name) && !SCRIPT_URL.test(value))) return;
      element.setAttribute(`${HELD}${name}`, value);
      element.removeAttribute(name);
    }),
  );
  return doc.documentElement.outerHTML;
};

/** 화면에서 읽은 조각의 표시를 원래 동작으로 */
export const releaseLive = (html: string): string => {
  if (!html.includes(HELD)) return html;
  const box = document.createElement("template");
  box.innerHTML = html;
  box.content.querySelectorAll("*").forEach((element) =>
    Array.from(element.attributes).forEach(({ name, value }) => {
      if (!name.startsWith(HELD)) return;
      element.setAttribute(name.slice(HELD.length), value);
      element.removeAttribute(name);
    }),
  );
  return box.innerHTML;
};
