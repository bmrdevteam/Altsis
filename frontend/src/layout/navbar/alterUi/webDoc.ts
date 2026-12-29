/**
 * Alter 답 속 웹 문서(HTML 페이지·게임·체험 도구)를 찾아 카드로 띄우기 위한 순수 함수 모음.
 *
 * 경계(보안):
 * - 실행은 사용자가 「실행하기」를 누를 때만. 찾는 단계는 글만 다룬다.
 * - 실행 창은 WebDocFrame 하나만 만든다: sandbox="allow-scripts"(같은 출처·양식·팝업·맨 위 창 이동·알림창 없음).
 * - 문서 맨 앞에 CSP를 끼워 바깥 통신(fetch·XHR·WebSocket·외부 스크립트·글꼴·이미지)을 모두 막는다.
 *   sandbox라 학교 화면의 로그인(쿠키·저장소)과 자료에 손댈 수 없고, CSP라 문서에 든 것을 밖으로 보낼 수 없다.
 * - 너무 큰 문서(WEB_DOC_MAX_BYTES 넘음)는 실행하지 않고 코드 보기·받기만 둔다.
 */
import i18n from "i18n";
import {
  buildCanvasSrcDoc,
  parseCanvasContent,
  titleFromHtml,
} from "components/markdown/canvas/canvasModel";
import { LOCKED_DOC_CSP, withCsp } from "components/markdown/canvas/sandboxCsp";

/** Alter 입력칸이 「채워 줘」 부탁을 받는 이름(ChatInputBar composeChannel) */
export const ALTER_COMPOSE_CHANNEL = "alter";

export const WEB_DOC_MAX_BYTES = 300 * 1024;

/** 실행 창에 주는 권한은 스크립트 하나뿐이다. allow-same-origin을 더하면 막힌 창이 아니게 된다. */
export const WEB_DOC_SANDBOX = "allow-scripts";

/** 기기 기능(카메라·마이크·위치·클립보드·전체 화면 등)도 쓰지 못하게 한다. */
export const WEB_DOC_ALLOW = [
  "camera 'none'",
  "microphone 'none'",
  "geolocation 'none'",
  "clipboard-read 'none'",
  "clipboard-write 'none'",
  "display-capture 'none'",
  "fullscreen 'none'",
  "payment 'none'",
  "usb 'none'",
  "serial 'none'",
  "bluetooth 'none'",
].join("; ");

/** 문서 안 글·스타일·스크립트만 쓰고, 바깥에서 불러오거나 밖으로 보내는 것은 모두 막는다(components/markdown/canvas/sandboxCsp.ts). */
export const WEB_DOC_CSP = LOCKED_DOC_CSP;

export type TWebDocKind = "html" | "html-app" | "canvas";

export type TWebDoc = {
  /** 답에 쓰인 그대로의 코드(코드 보기·복사) */
  source: string;
  /** 실행·받기에 쓰는 완성된 HTML 문서 */
  html: string;
  title: string;
  kind: TWebDocKind;
  /** html의 UTF-8 바이트 수 */
  bytes: number;
  /** 같은 웹 문서를 고친 판(2부터). 처음 만든 문서에는 없다. */
  version?: number;
};

export type TWebDocSegment = { type: "text"; text: string } | { type: "doc"; doc: TWebDoc };

/** 그냥 ```html 블록은 페이지처럼 보일 때만 웹 문서로 본다(태그 한두 줄 예시는 코드로 둔다). */
const PAGE_LIKE = /<script\b|<canvas\b|<!doctype\s+html|<html[\s>]|<body[\s>]/i;
const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})\s*([^\s`]*)[^`]*$/;

export const utf8Bytes = (text: string) => {
  let n = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 0x80) n += 1;
    else if (code < 0x800) n += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      n += 4;
      i += 1;
    } else n += 3;
  }
  return n;
};

const kindOf = (info: string, body: string): TWebDocKind | null => {
  const lang = info.toLowerCase().split(":")[0];
  if (lang === "html-app" || lang === "canvas") return lang;
  if (lang === "html" && PAGE_LIKE.test(body)) return "html";
  return null;
};

/** 제목이 없으면 첫 큰 제목(h1·h2)의 글을 쓴다. */
const headingFromHtml = (html: string) => {
  const match = /<h[12]\b[^>]*>([\s\S]*?)<\/h[12]>/i.exec(html);
  return match ? match[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim() : "";
};

export const webDocFromFence = (info: string, body: string): TWebDoc | null => {
  const kind = kindOf(info, body);
  if (!kind || !body.trim()) return null;
  const payload = kind === "html" ? null : parseCanvasContent(body);
  const html = payload ? buildCanvasSrcDoc(payload) : body;
  // html-app·canvas는 감쌀 때 기본 제목(캔버스)이 붙으므로, 쓴 글에서 먼저 제목을 찾는다.
  const page = payload ? String(payload.html || "") : body;
  const title = String(payload?.title || "").trim() || titleFromHtml(page) || headingFromHtml(page) || "웹 문서";
  return { source: body, html, title, kind, bytes: utf8Bytes(html) };
};

/**
 * 답을 글 조각과 웹 문서 조각으로 나눈다. 닫히지 않은 코드 블록(아직 쓰는 중)은 글로 둔다.
 * 웹 문서가 없으면 글 조각 하나만 돌려준다.
 */
export const splitWebDocs = (markdown: string): TWebDocSegment[] => {
  const lines = String(markdown || "").split("\n");
  const out: TWebDocSegment[] = [];
  let text: string[] = [];
  const flushText = () => {
    const joined = text.join("\n").replace(/^\n+|\n+$/g, "");
    if (joined.trim()) out.push({ type: "text", text: joined });
    text = [];
  };
  for (let i = 0; i < lines.length; i += 1) {
    const open = FENCE_OPEN.exec(lines[i]);
    if (!open) {
      text.push(lines[i]);
      continue;
    }
    const mark = open[1];
    let close = -1;
    for (let j = i + 1; j < lines.length; j += 1) {
      const trimmed = lines[j].trim();
      if (trimmed.length >= mark.length && trimmed === mark[0].repeat(trimmed.length)) {
        close = j;
        break;
      }
    }
    if (close < 0) {
      text.push(...lines.slice(i));
      break;
    }
    const block = lines.slice(i, close + 1);
    const doc = webDocFromFence(open[2], lines.slice(i + 1, close).join("\n"));
    if (doc) {
      flushText();
      out.push({ type: "doc", doc });
    } else {
      text.push(...block);
    }
    i = close;
  }
  flushText();
  return out;
};

/** 서버가 웹 문서로 정한 문서 초안의 종류(backend/src/alter/core/webPage.js WEB_DOC_TYPE). */
export const WEB_DOC_TYPE = "web";

/**
 * 문서 초안이 웹 문서이면 카드에 쓸 문서를 만든다. 서버가 정한 docType "web"을 따르고, 그 전에 '일반 문서'로
 * 만들어진 HTML 페이지(2026-12-18 스네이크 게임)나 본문 전체가 코드 블록 하나인 초안도 같은 카드로 보인다.
 */
export const webDocFromDraft = (draft: { title?: string; content?: string; docType?: string; version?: number }): TWebDoc | null => {
  const content = String(draft?.content || "").trim();
  if (!content) return null;
  const parts = splitWebDocs(content);
  const doc =
    parts.length === 1 && parts[0].type === "doc"
      ? parts[0].doc
      : draft.docType === WEB_DOC_TYPE || content.startsWith("<")
        ? webDocFromFence("html", content)
        : null;
  if (!doc) return null;
  const version = Number(draft.version) > 1 ? Math.floor(Number(draft.version)) : undefined;
  return { ...doc, title: String(draft.title || "").trim() || doc.title, ...(version ? { version } : {}) };
};

export const hasWebDoc = (segments: TWebDocSegment[]) => segments.some((part) => part.type === "doc");

export const canRunWebDoc = (doc: Pick<TWebDoc, "bytes" | "html">) => !!doc.html.trim() && doc.bytes <= WEB_DOC_MAX_BYTES;

/** 문서 맨 앞에 막는 규칙(CSP)을 끼운다. */
export const lockDownHtml = (html: string) => withCsp(html, LOCKED_DOC_CSP);

/** 받는 파일 이름: 파일 이름에 못 쓰는 글자를 빼고 .html을 붙인다. */
export const webDocFileName = (title: string) => {
  const safe = Array.from(String(title || ""))
    .filter((ch) => !'\\/:*?"<>|'.includes(ch) && ch.charCodeAt(0) >= 32)
    .join("")
    .trim()
    .slice(0, 60);
  return `${safe || "웹 문서"}.html`;
};

/** 코드 보기에 쓰는 줄 목록. 아주 긴 코드는 앞부분만 그리고 남은 줄 수를 알린다. */
export const WEB_DOC_CODE_LINES = 3000;
export const codeLines = (source: string) => {
  const all = String(source || "").split("\n");
  return { lines: all.slice(0, WEB_DOC_CODE_LINES), hidden: Math.max(0, all.length - WEB_DOC_CODE_LINES) };
};

/* 버린 문서: 이 기기에서만 카드를 접어 둔다(대화 기록은 그대로). */
const DISMISSED_KEY = "alter.webDoc.dismissed";
const DISMISSED_MAX = 200;

export const webDocId = (doc: Pick<TWebDoc, "source">) => {
  let hash = 5381;
  const text = doc.source;
  for (let i = 0; i < text.length; i += 1) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
  return `${hash.toString(36)}-${text.length.toString(36)}`;
};

const readDismissed = (): string[] => {
  try {
    const raw = window.localStorage.getItem(DISMISSED_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((item) => typeof item === "string") : [];
  } catch {
    return [];
  }
};

export const isWebDocDismissed = (id: string) => readDismissed().includes(id);

export const setWebDocDismissed = (id: string, dismissed: boolean) => {
  const rest = readDismissed().filter((item) => item !== id);
  const next = dismissed ? [...rest, id].slice(-DISMISSED_MAX) : rest;
  try {
    window.localStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
  } catch {
    /* 저장소를 못 쓰면 이번 화면에서만 접는다 */
  }
};

/** 카드 머리줄의 종류 글: 고친 판은 몇 판인지 붙인다. */
export const webDocKindLabel = (doc: Pick<TWebDoc, "version">) => (doc.version ? i18n.t("alter:web.kindVersion", { n: doc.version }) : i18n.t("alter:web.kind"));

/** 대화 속 카드의 머리줄: 몇 판인지만(처음 판은 아무것도 적지 않는다, 시안 H). */
export const webDocVersionLabel = (doc: Pick<TWebDoc, "version">) => (doc.version ? i18n.t("alter:web.version", { n: doc.version }) : "");

/**
 * 휴대폰 폭(이보다 좁은 화면)에서는 대화 안에서 실행하지 않는다(시안 G2·G3).
 * 2026-12-18 시험 서버: 답 말풍선 → 웹 문서 카드 → 실행 틀 → 앱 자신의 카드가 겹쳐 앱 폭이 260px 남짓으로 줄었다.
 * 그래서 대화에는 한 줄 카드만 두고, 실행은 화면 전체에서 한다.
 */
export const COMPACT_MAX_VIEW = 768;

export type TWebDocSpot = "side" | "inline" | "full";

/** 어디서 실행할지 한 곳에서 정한다: PC 옆 칸 → 휴대폰은 화면 전체 → 그 밖은 카드 안. */
export const runSpot = (viewWidth: number, side: TSidePlace | null): TWebDocSpot => {
  if (side) return "side";
  return viewWidth < COMPACT_MAX_VIEW ? "full" : "inline";
};

/** PC 옆 칸: 화면이 넓고 Alter 창 왼쪽에 이만큼 자리가 있을 때만 쓴다. 아니면 카드 안에서 돈다. */
export const SIDE_MIN_VIEW = 1024;
export const SIDE_MIN_WIDTH = 420;
const SIDE_MAX_WIDTH = 760;
const SIDE_GAP = 12;

export type TSidePlace = { top: number; left: number; width: number; height: number };

/** Alter 창(고정 위치) 자리에서 옆 칸 자리를 정한다. 자리가 모자라면 null. */
export const sidePlace = (panel: { left: number; top: number; height: number }, viewWidth: number): TSidePlace | null => {
  const room = panel.left - SIDE_GAP * 2;
  if (viewWidth < SIDE_MIN_VIEW || room < SIDE_MIN_WIDTH || panel.height < 240) return null;
  const width = Math.min(SIDE_MAX_WIDTH, room);
  return { top: panel.top, height: panel.height, width, left: panel.left - SIDE_GAP - width };
};
