/**
 * 웹 문서(실행하는 HTML 페이지) 판별. 문서 초안의 종류는 만들 때 한 곳에서 정한다.
 *
 * 2026-12-18 시험 서버: "스네이크 게임 만들어줘"가 write_document로 '일반 문서' 초안이 되어 카드가 HTML을
 * 글자로만 그렸다(버튼·스크립트가 빠짐). 웹 문서 카드는 답 글의 코드 블록만 보고 있었다. 이제 초안을 만들 때
 * 본문이 페이지이면 docType "web"으로 정하고, 화면은 그 종류를 보고 웹 문서 카드(누를 때만 막힌 창에서 실행)를 낸다.
 * 화면 쪽 같은 판별: frontend/src/layout/navbar/alterUi/webDoc.ts의 webDocFromDraft.
 */

export const WEB_DOC_TYPE = "web";

/** 웹 문서 한 개의 크기 한도. 화면이 실행하는 한도(frontend alterUi/webDoc.ts WEB_DOC_MAX_BYTES)와 같다. */
export const WEB_DOC_MAX_BYTES = 300 * 1024;

// 스크립트·캔버스가 있거나 문서 전체 틀(doctype·html·body)을 갖춘 것을 페이지로 본다. 표·문단만 있는 HTML 문서는 아니다.
const PAGE_LIKE = /<script\b|<canvas\b|<!doctype\s+html|<html[\s>]|<body[\s>]/i;
// 본문 전체를 감싼 코드 블록 하나(```html … ```). 앞뒤에 다른 글이 있으면 감싼 것으로 보지 않는다.
const WRAPPED = /^(`{3,}|~{3,})[ \t]*(html?)?[^\n]*\n([\s\S]*?)\n?\1[ \t]*$/i;

/** 본문이 웹 페이지이면 실행할 HTML을, 아니면 null을 돌려준다. */
export const webPageFrom = (content) => {
  const text = String(content || "").trim();
  if (!text) return null;
  const wrapped = text.match(WRAPPED);
  const html = (wrapped ? wrapped[3] : text).trim();
  if (!html.startsWith("<") || !PAGE_LIKE.test(html)) return null;
  return html;
};

export const isWebDocDraft = (draft) => draft?.kind === "document" && draft?.docType === WEB_DOC_TYPE;

// 사람이 읽는 글을 담은 초안 칸. 날짜·발신·검토·외국 문자 손질 같은 글 손질은 이 칸에만 한다.
const PROSE_FIELDS = { document: "content", activity: "description" };

/**
 * 글 손질을 받을 초안 칸 이름. 웹 문서는 HTML 코드라 없다(null).
 * 발신 줄을 붙이거나 문장을 다듬으면 스크립트가 깨지므로, 모든 글 손질이 이 한 곳을 거친다.
 */
export const proseField = (draft) => {
  if (!draft || typeof draft !== "object" || isWebDocDraft(draft)) return null;
  return PROSE_FIELDS[draft.kind] || null;
};

// 바깥 주소에서 불러오는 스크립트·스타일(<script src="https://…">, <link href="//…">, @import url(http…)).
const OUTSIDE_FILE = /<(?:script|link)\b[^>]*\b(?:src|href)\s*=\s*["']?(?:https?:)?\/\/[^"'\s>]+|@import\s+(?:url\()?["']?(?:https?:)?\/\/[^"')\s]+/gi;

// 바깥과 주고받는 스크립트(fetch·XHR·웹소켓·EventSource). 막힌 창은 connect-src 'none'이라 늘 실패한다.
// 2026-12-19 시험 서버: "성경 본문도 읽게"에 Alter가 공개 성경 API를 fetch로 "연동했다"고 했지만 막힌 창에선 될 수 없다.
const NETWORK_CALL = /\bfetch\s*\(|\bXMLHttpRequest\b|\bnew\s+WebSocket\s*\(|\bnew\s+EventSource\s*\(|\bnavigator\.sendBeacon\s*\(/g;

/** 웹 문서가 바깥에서 불러오는 파일들과 바깥과 주고받는 호출. 막힌 창(CSP)에서는 모두 실패한다. */
export const outsideFiles = (html) => [...(String(html || "").match(OUTSIDE_FILE) || []), ...(String(html || "").match(NETWORK_CALL) || [])];
