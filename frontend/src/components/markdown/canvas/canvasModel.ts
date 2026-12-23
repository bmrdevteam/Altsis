import i18n from "i18n";
/** 인라인 캔버스 최대 용량 (조립된 srcdoc 기준) */
export const CANVAS_MAX_BYTES = 100 * 1024;

/** 코드 캔버스 iframe sandbox. same-origin을 넣지 않아 부모 페이지와 격리한다. */
export const CANVAS_IFRAME_SANDBOX = "allow-scripts allow-modals";

export const DEFAULT_CANVAS_HEIGHT = 500;

/** 에디터·뷰어 공통 최소 높이(px) */
export const CANVAS_MIN_HEIGHT = 200;

/**
 * 코드 편집 중 본문(에디터·미리보기) 높이의 하한(px).
 * 캔버스 높이가 이보다 낮아도 편집할 때는 코드가 보일 만큼 넓힌다.
 */
export const CANVAS_EDITING_MIN_HEIGHT = 360;

/**
 * "내용에 맞춤" 높이의 저장값. 마크다운에는 ```html-app:auto```로 쓴다.
 * 미리보기가 알려 준 내용 높이로 그리고, 재기 전에는 기본 높이로 그린다.
 */
export const CANVAS_HEIGHT_AUTO = -1;

/** 내용에 맞춤일 때 늘어날 수 있는 최대 높이(px). 100vh 같은 내용이 끝없이 늘지 않게. */
export const CANVAS_AUTO_MAX_HEIGHT = 1600;

export function isAutoCanvasHeight(height?: number | null): boolean {
  return height === CANVAS_HEIGHT_AUTO;
}

/** 펜스 높이 표기(```html-app:300``` / ```html-app:auto```의 뒷부분)를 저장값으로 */
export function parseFenceHeight(raw?: string | null): number {
  if (!raw) return 0;
  if (raw === "auto") return CANVAS_HEIGHT_AUTO;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** 툴바 높이 프리셋. 저장값 0(예전 "자동")은 기본 높이(M)로 그린다. */
export const CANVAS_HEIGHT_PRESETS = [
  { label: "S", value: 300 },
  { label: "M", value: DEFAULT_CANVAS_HEIGHT },
  { label: "L", value: 700 },
] as const;

/** 저장된 높이를 실제로 그릴 높이로 바꾼다. 0·누락·내용에 맞춤(재기 전)은 기본 높이. */
export function effectiveCanvasHeight(height?: number | null): number {
  if (!height || height <= 0) return DEFAULT_CANVAS_HEIGHT;
  return Math.max(CANVAS_MIN_HEIGHT, height);
}

/** 새 캔버스 삽입 시 넣는 한 문서 뼈대 */
export const CANVAS_HTML_STARTER = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title></title>
<style>
</style>
</head>
<body>
<script>
</script>
</body>
</html>
`;

export type CanvasPayload = {
  v: 1;
  title?: string;
  html: string;
  css: string;
  javascript: string;
};

/** TipTap htmlEmbed 노드 속성 */
export interface HtmlEmbedAttrs {
  embedType: "code" | "url";
  content: string;
  height: number;
  title?: string;
  html?: string;
  css?: string;
  javascript?: string;
  /** 인라인 코드 편집기 열림 여부 (마크다운·HTML로는 저장되지 않음) */
  editing?: boolean;
}

export type HtmlEmbedCodeAttrs = {
  embedType: "code";
  height: number;
  title?: string;
  html: string;
  css: string;
  javascript: string;
  content: string;
};

const INTERACTIVE_FENCE_RE =
  /```(?:html-app|canvas)(?::(?:\d+|auto))?[ \t]*\r?\n[\s\S]*?```/g;

const INTERACTIVE_FENCE_BLOCK_RE =
  /```(html-app|canvas)(?::(\d+|auto))?[ \t]*\r?\n([\s\S]*?)```/g;

const CANVAS_JSON_START_RE = /\{\s*"(?:v|html)"\s*:/;

export function emptyCanvasPayload(title = ""): CanvasPayload {
  return {
    v: 1,
    ...(title ? { title } : {}),
    html: "",
    css: "",
    javascript: "",
  };
}

export function isCompleteHtmlDocument(html: string): boolean {
  return /<!DOCTYPE\s+html/i.test(html) || /<html[\s>]/i.test(html);
}

/** 유효한 canvas JSON이 아니면 레거시 html-app 본문으로 본다. */
export function isLegacyHtmlApp(text: string): boolean {
  return parseCanvasJson(text) == null;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function unescapeJsonStringFragment(raw: string): string {
  try {
    return JSON.parse(`"${raw}"`) as string;
  } catch {
    return raw
      .replace(/\\n/g, "\n")
      .replace(/\\t/g, "\t")
      .replace(/\\r/g, "\r")
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, "\\");
  }
}

/** HTML 본문: JSON 이스케이프 줄바꿈만 풀어 실제 태그의 따옴표는 유지 */
function unescapeHtmlField(raw: string): string {
  return raw.replace(/\\n/g, "\n").replace(/\\t/g, "\t").replace(/\\r/g, "\r");
}

function stripInnerInteractiveFence(html: string): string {
  return html
    .trim()
    .replace(/^```(?:html-app|canvas)(?::(?:\d+|auto))?[ \t]*\r?\n?/, "")
    .replace(/\r?\n```[ \t]*$/, "")
    .trim();
}

function objectToPayload(parsed: Record<string, unknown>): CanvasPayload | null {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }
  const hasCanvasShape =
    parsed.v === 1 ||
    "html" in parsed ||
    "css" in parsed ||
    "javascript" in parsed ||
    "js" in parsed;
  if (!hasCanvasShape) return null;
  const title = asString(parsed.title).trim();
  return {
    v: 1,
    ...(title ? { title } : {}),
    html: asString(parsed.html),
    css: asString(parsed.css),
    javascript: asString(parsed.javascript || parsed.js),
  };
}

function parseRawCanvasObject(text: string): CanvasPayload | null {
  const trimmed = String(text || "").trim();
  if (!trimmed.startsWith("{")) return null;
  try {
    return objectToPayload(JSON.parse(trimmed) as Record<string, unknown>);
  } catch {
    return null;
  }
}

function stripOuterInteractiveFence(text: string): string {
  const trimmed = String(text || "").trim();
  const fenced = trimmed.match(
    /^```(?:html-app|canvas)(?::(?:\d+|auto))?[ \t]*\r?\n([\s\S]*?)\r?\n```[ \t]*$/
  );
  if (fenced) return fenced[1].trim();
  if (trimmed.startsWith("{") && trimmed.endsWith("```")) {
    return trimmed.replace(/\n?```[ \t]*$/, "").trim();
  }
  return trimmed;
}

/** JSON.stringify가 깨져 태그가 노출된 canvas 포장을 복구 */
function tryParseLeakedCanvas(text: string): CanvasPayload | null {
  const src = String(text || "").trim();
  const htmlKey = src.search(/"html"\s*:\s*"/);
  if (htmlKey < 0) return null;
  const brace = src.indexOf("{");
  if (brace < 0 || brace > htmlKey) return null;

  const htmlToken = src.slice(htmlKey).match(/"html"\s*:\s*"/);
  if (!htmlToken) return null;
  const htmlValueStart = htmlKey + htmlToken[0].length;

  const tailRe =
    /"\s*,\s*"css"\s*:\s*"((?:\\.|[^"\\])*)"\s*,\s*"(?:javascript|js)"\s*:\s*"((?:\\.|[^"\\])*)"(?:\s*,\s*"title"\s*:\s*"((?:\\.|[^"\\])*)")?\s*\}\s*(?:```)?\s*$/;
  const tailMatch = src.match(tailRe);
  if (!tailMatch || tailMatch.index == null) return null;
  if (tailMatch.index < htmlValueStart) return null;

  let html = unescapeHtmlField(src.slice(htmlValueStart, tailMatch.index));
  html = stripInnerInteractiveFence(html);
  const title = tailMatch[3] ? unescapeJsonStringFragment(tailMatch[3]).trim() : "";
  return {
    v: 1,
    ...(title ? { title } : {}),
    html,
    css: unescapeJsonStringFragment(tailMatch[1]),
    javascript: unescapeJsonStringFragment(tailMatch[2]),
  };
}

function unwrapNestedCanvasHtml(payload: CanvasPayload): CanvasPayload {
  let current = payload;
  for (let i = 0; i < 3; i += 1) {
    const inner =
      parseRawCanvasObject(current.html) || tryParseLeakedCanvas(current.html);
    if (!inner) break;
    const title = current.title || inner.title;
    current = {
      v: 1,
      ...(title ? { title } : {}),
      html: inner.html,
      css: current.css.trim() ? current.css : inner.css,
      javascript: current.javascript.trim()
        ? current.javascript
        : inner.javascript,
    };
  }
  return current;
}

function parseCanvasJson(text: string): CanvasPayload | null {
  const prepared = stripOuterInteractiveFence(text);
  if (!prepared.startsWith("{") && !CANVAS_JSON_START_RE.test(prepared)) {
    return tryParseLeakedCanvas(prepared);
  }
  const jsonText = prepared.startsWith("{")
    ? prepared
    : prepared.slice(prepared.search(CANVAS_JSON_START_RE));
  const parsed =
    parseRawCanvasObject(jsonText) ||
    (() => {
      const start = jsonText.indexOf("{");
      const end = jsonText.lastIndexOf("}");
      if (start < 0 || end <= start) return null;
      return parseRawCanvasObject(jsonText.slice(start, end + 1));
    })();
  if (parsed) return unwrapNestedCanvasHtml(parsed);
  return tryParseLeakedCanvas(prepared) || tryParseLeakedCanvas(jsonText);
}

/** ```canvas``` JSON 또는 레거시 ```html-app``` 원본 HTML을 payload로 변환 */
export function parseCanvasContent(text: string): CanvasPayload {
  return (
    parseCanvasJson(text) ?? {
      v: 1,
      html: String(text ?? ""),
      css: "",
      javascript: "",
    }
  );
}

export function serializeCanvasPayload(payload: CanvasPayload): string {
  const body: CanvasPayload = {
    v: 1,
    html: payload.html || "",
    css: payload.css || "",
    javascript: payload.javascript || "",
  };
  const title = payload.title?.trim();
  if (title) body.title = title;
  return JSON.stringify(body);
}

/** 분리된 css/js가 있어 한 문서로 펼쳐야 하면 true. 제목만으로는 canvas JSON을 쓰지 않는다. */
export function shouldSerializeAsCanvas(payload: CanvasPayload): boolean {
  return Boolean(payload.css.trim() || payload.javascript.trim());
}

function heightSuffix(height: number): string {
  if (isAutoCanvasHeight(height)) return ":auto";
  return height > 0 ? `:${height}` : "";
}

export function serializeCanvasFence(
  payload: CanvasPayload,
  height = 0
): string {
  return `\`\`\`canvas${heightSuffix(height)}\n${serializeCanvasPayload(payload)}\n\`\`\``;
}

export function serializeHtmlAppFence(html: string, height = 0): string {
  return `\`\`\`html-app${heightSuffix(height)}\n${html}\n\`\`\``;
}

export function serializeCodeEmbed(
  payload: CanvasPayload,
  height = 0
): string {
  return serializeHtmlAppFence(flattenCanvasToHtml(payload), height);
}

/**
 * 조회 전에 새어 나온 canvas JSON·잘린 포장을 정상 펜스로 되돌린다.
 */
export function repairCanvasMarkdown(content: string): string {
  const text = String(content ?? "");
  if (!text.trim()) return text;

  const repairedFences = text.replace(
    new RegExp(INTERACTIVE_FENCE_BLOCK_RE.source, "g"),
    (full, _kind, heightStr, body) => {
      const height = parseFenceHeight(heightStr);
      const parsed = parseCanvasJson(body);
      if (!parsed) return full;
      return serializeCodeEmbed(parsed, height || 0);
    }
  );

  const trimmed = repairedFences.trim();
  const hasInteractiveFence = /```(?:html-app|canvas)(?::(?:\d+|auto))?\b/.test(
    repairedFences
  );

  // 앞 문단 + 이미 펜스된 캔버스는 그대로 둔다.
  if (hasInteractiveFence && !trimmed.startsWith("{")) {
    return repairedFences;
  }

  // 문서 전체가 펜스 없는 JSON(끝 ``` 허용)일 때만 통째 교체
  if (trimmed.startsWith("{")) {
    const whole = parseCanvasJson(trimmed);
    if (whole) {
      return serializeCodeEmbed(whole);
    }
  }

  if (hasInteractiveFence) {
    return repairedFences;
  }

  const jsonStart = repairedFences.search(CANVAS_JSON_START_RE);
  if (jsonStart >= 0) {
    const slice = repairedFences.slice(jsonStart);
    const embedded = parseCanvasJson(slice);
    if (embedded) {
      const before = repairedFences.slice(0, jsonStart).trimEnd();
      const fenced = serializeCodeEmbed(embedded);
      return before ? `${before}\n\n${fenced}` : fenced;
    }
  }

  return repairedFences;
}

function looksLikeCanvasJsonText(html: string): boolean {
  const trimmed = html.trim();
  return trimmed.startsWith("{") && /"html"\s*:/.test(trimmed);
}

function resolveCanvasPayload(payload: CanvasPayload): CanvasPayload {
  const fromHtml =
    parseCanvasJson(payload.html) || tryParseLeakedCanvas(payload.html);
  if (!fromHtml) return payload;
  const title = payload.title || fromHtml.title;
  return {
    v: 1,
    ...(title ? { title } : {}),
    html: fromHtml.html,
    css: payload.css.trim() ? payload.css : fromHtml.css,
    javascript: payload.javascript.trim()
      ? payload.javascript
      : fromHtml.javascript,
  };
}

function escapeClosingTag(source: string, tag: string): string {
  const re = new RegExp(`</${tag}`, "gi");
  return source.replace(re, `<\\/${tag}`);
}

/**
 * HTML/CSS/JS를 iframe srcdoc으로 조립한다.
 * 레거시 전체 HTML 문서(css/js 없음)는 그대로 쓴다.
 */
export function buildCanvasSrcDoc(payload: CanvasPayload): string {
  const resolved = resolveCanvasPayload(payload);
  const html = resolved.html || "";
  const css = resolved.css || "";
  const javascript = resolved.javascript || "";

  if (
    !css.trim() &&
    !javascript.trim() &&
    isCompleteHtmlDocument(html) &&
    !looksLikeCanvasJsonText(html)
  ) {
    return html;
  }

  const safeCss = escapeClosingTag(css, "style");
  const safeJs = escapeClosingTag(javascript, "script");
  const title = resolved.title?.trim() || "캔버스";

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtmlText(title)}</title>
<style>${safeCss}</style>
</head>
<body>
${html}
${safeJs ? `<script>${safeJs}<\/script>` : ""}
</body>
</html>`;
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function unescapeHtmlText(text: string): string {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

/** HTML 문서의 <title>을 읽어 툴바 제목과 맞춘다. */
export function titleFromHtml(html: string): string {
  const match = String(html || "").match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  if (!match) return "";
  return unescapeHtmlText(match[1]).trim();
}

/** 제목 필드 값을 문서 <title>에 반영한다. */
export function applyCanvasTitle(html: string, title: string): string {
  const source = String(html || "");
  const escaped = escapeHtmlText(title.trim());
  if (/<title\b[^>]*>[\s\S]*?<\/title>/i.test(source)) {
    return source.replace(
      /<title\b[^>]*>[\s\S]*?<\/title>/i,
      `<title>${escaped}</title>`
    );
  }
  if (/<head\b[^>]*>/i.test(source)) {
    return source.replace(
      /<head\b([^>]*)>/i,
      `<head$1><title>${escaped}</title>`
    );
  }
  return source;
}

/**
 * 분리된 css/js·제목을 한 HTML 문서로 펼친다.
 * 이미 완전체이고 css/js가 없으면 문서를 유지하고 제목만 맞춘다.
 */
export function flattenCanvasToHtml(payload: CanvasPayload): string {
  const resolved = resolveCanvasPayload(payload);
  const html = resolved.html || "";
  const css = resolved.css || "";
  const javascript = resolved.javascript || "";
  const title = resolved.title?.trim();

  if (!css.trim() && !javascript.trim()) {
    if (!html.trim() && !title) return html;
    if (isCompleteHtmlDocument(html) && !looksLikeCanvasJsonText(html)) {
      return title ? applyCanvasTitle(html, title) : html;
    }
  }
  return buildCanvasSrcDoc(resolved);
}

/** 미리보기 iframe → 부모로 오류를 알릴 때 쓰는 메시지 type */
export const CANVAS_ERROR_MESSAGE = "altsis-canvas-error";

/**
 * 미리보기의 오류·console 출력을 부모 창으로 보내는 스크립트. 사용자 스크립트보다 먼저
 * 실행돼야 하고, 줄 번호가 밀리지 않도록 줄바꿈 없이 한 줄로 끼운다.
 * 무한 반복 출력으로 부모가 멈추지 않게 한 번 실행에 CANVAS_MAX_REPORTS개까지만 보낸다.
 *
 * 다시 실행해도 스크롤 위치를 지키려고, 스크롤할 때 위치(kind "scroll")를 알리고
 * 다시 로드되기 직전(pagehide)에도 한 번 더 알린다(스크롤 이벤트가 늦거나 빠진 경우 대비).
 * 로드가 끝나면 "ready"를 보낸다. 부모가 "restore"로 답하면 그 위치로 옮긴다.
 * (sandbox라 부모가 iframe 안을 직접 읽거나 옮길 수 없다)
 */
export const CANVAS_MAX_REPORTS = 500;

const CANVAS_ERROR_REPORTER = `<script>(function(){var n=0,M=${CANVAS_MAX_REPORTS};var P=function(d){n++;if(n>M+1)return;if(n===M+1)d={kind:"console",level:"warn",message:"출력이 너무 많아 이후는 표시하지 않습니다."};d.type="${CANVAS_ERROR_MESSAGE}";try{parent.postMessage(d,"*")}catch(_){}};var f=function(v){if(typeof v==="string")return v;if(v instanceof Error)return v.name+": "+v.message;if(typeof v==="function")return "ƒ "+(v.name||"(익명)")+"()";if(typeof v==="undefined")return "undefined";try{var j=JSON.stringify(v);if(j!==undefined)return j}catch(_){}return String(v)};["log","info","warn","error","debug"].forEach(function(l){var o=console[l];console[l]=function(){var a=[];for(var i=0;i<arguments.length;i++)a.push(f(arguments[i]));P({kind:"console",level:l,message:a.join(" ")});if(o)return o.apply(console,arguments)}});window.addEventListener("error",function(e){P({kind:"error",level:"error",message:String(e.message||"스크립트 오류"),line:e.lineno||0})});window.addEventListener("unhandledrejection",function(e){var r=e.reason;P({kind:"error",level:"error",message:"처리되지 않은 Promise 오류: "+(r&&r.message?r.message:f(r))})});(function(){var seen={},L={script:"스크립트",link:"스타일·글꼴",css:"CSS 리소스",img:"이미지",image:"이미지",video:"동영상",audio:"오디오",iframe:"iframe",other:"기타"};var N=function(how,u){var a;try{a=new URL(String(u),document.baseURI)}catch(_){return}if(!/^(https?|wss?):$/.test(a.protocol))return;var k=how+" "+a.href;if(seen[k])return;seen[k]=1;P({kind:"network",level:"network",message:how+" "+a.href})};if(window.fetch){var of=window.fetch;window.fetch=function(i,o){try{N("fetch "+String((o&&o.method)||(i&&i.method)||"GET").toUpperCase(),i&&i.url?i.url:i)}catch(_){}return of.apply(this,arguments)}}if(window.XMLHttpRequest){var xo=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(m,u){try{N("XHR "+String(m).toUpperCase(),u)}catch(_){}return xo.apply(this,arguments)}}var wrap=function(name,label){var C=window[name];if(!C)return;var X=function(u,p){try{N(label,u)}catch(_){}return arguments.length>1?new C(u,p):new C(u)};X.prototype=C.prototype;for(var key in C)try{X[key]=C[key]}catch(_){}["CONNECTING","OPEN","CLOSING","CLOSED"].forEach(function(c){if(c in C)X[c]=C[c]});window[name]=X};wrap("WebSocket","WebSocket");wrap("EventSource","EventSource");if(navigator.sendBeacon){var sb=navigator.sendBeacon.bind(navigator);navigator.sendBeacon=function(u,d){try{N("sendBeacon",u)}catch(_){}return sb(u,d)}}try{new PerformanceObserver(function(l){l.getEntries().forEach(function(e){var t=e.initiatorType;if(t==="fetch"||t==="xmlhttprequest"||t==="beacon")return;N(L[t]||t,e.name)})}).observe({type:"resource",buffered:true})}catch(_){}})();var S=function(d){d.type="${CANVAS_ERROR_MESSAGE}";try{parent.postMessage(d,"*")}catch(_){}};var q=0,W=function(){S({kind:"scroll",x:window.scrollX,y:window.scrollY})};window.addEventListener("scroll",function(){if(q)return;q=1;setTimeout(function(){q=0;W()},80)});window.addEventListener("pagehide",W);window.addEventListener("message",function(e){var d=e.data;if(e.source!==parent||!d||d.type!=="${CANVAS_ERROR_MESSAGE}"||d.kind!=="restore")return;var x=Number(d.x)||0,y=Number(d.y)||0;window.scrollTo(x,y);setTimeout(function(){window.scrollTo(x,y)},60)});window.addEventListener("load",function(){S({kind:"ready"})})})();</script>`;

/** network: 캔버스가 바깥 주소로 보낸 요청·불러온 파일(막지 않고 알리기만 한다) */
export type CanvasReportLevel = "log" | "info" | "warn" | "error" | "debug" | "network";

export interface CanvasReport {
  /** error: 잡히지 않은 오류(오류 줄에도 표시), console: console.* 출력·외부 통신 알림 */
  kind: "error" | "console";
  level: CanvasReportLevel;
  /** 줄 번호가 있으면 붙인 표시용 문구 */
  text: string;
}

const REPORT_LEVELS: CanvasReportLevel[] = ["log", "info", "warn", "error", "debug", "network"];
const MAX_REPORT_TEXT = 2000;

export type CanvasFrameSignal =
  | { kind: "scroll"; x: number; y: number }
  | { kind: "ready" }
  | { kind: "size"; h: number };

/** 미리보기 iframe의 스크롤 위치 알림·로드 완료 신호. 다른 메시지면 null. */
export function parseCanvasFrameSignal(data: unknown): CanvasFrameSignal | null {
  if (!data || typeof data !== "object") return null;
  const d = data as { type?: unknown; kind?: unknown; x?: unknown; y?: unknown };
  if (d.type !== CANVAS_ERROR_MESSAGE) return null;
  if (d.kind === "ready") return { kind: "ready" };
  if (d.kind === "size") {
    const h = Number((d as { h?: unknown }).h);
    return Number.isFinite(h) && h > 0 ? { kind: "size", h } : null;
  }
  if (d.kind !== "scroll") return null;
  const coord = (v: unknown) => (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0);
  return { kind: "scroll", x: coord(d.x), y: coord(d.y) };
}

/** 부모가 다시 로드된 미리보기에 보내는 "이 위치로 스크롤" 메시지 */
export function canvasRestoreScrollMessage(x: number, y: number) {
  return { type: CANVAS_ERROR_MESSAGE, kind: "restore" as const, x, y };
}

/** 미리보기 iframe이 보낸 메시지를 표시용 값으로 바꾼다. 형식이 다르면 null. */
export function parseCanvasReport(data: unknown): CanvasReport | null {
  if (!data || typeof data !== "object") return null;
  const d = data as { type?: unknown; kind?: unknown; level?: unknown; message?: unknown; line?: unknown };
  if (d.type !== CANVAS_ERROR_MESSAGE) return null;
  // 스크롤·준비 신호는 출력이 아니다
  if (["scroll", "ready", "restore", "size"].includes(String(d.kind))) return null;
  const kind = d.kind === "console" || d.kind === "network" ? "console" : "error";
  const level = REPORT_LEVELS.includes(d.level as CanvasReportLevel) ? (d.level as CanvasReportLevel) : "error";
  const raw = d.message == null ? (kind === "error" ? i18n.t("editor:canvas.unknownError") : "") : String(d.message);
  const body = raw.length > MAX_REPORT_TEXT ? `${raw.slice(0, MAX_REPORT_TEXT)}…` : raw;
  const line = Number(d.line);
  return { kind, level, text: line > 0 ? i18n.t("editor:canvas.reportWithLine", { text: body, line }) : body };
}

/** srcdoc의 <head> 바로 뒤 → <html> 바로 뒤 → <!DOCTYPE> 뒤 → 맨 앞 순으로 끼운다. */
function insertIntoHead(srcDoc: string, snippet: string): string {
  const source = String(srcDoc ?? "");
  const head = source.match(/<head\b[^>]*>/i);
  if (head && head.index != null) {
    const at = head.index + head[0].length;
    return source.slice(0, at) + snippet + source.slice(at);
  }
  const html = source.match(/<html\b[^>]*>/i);
  if (html && html.index != null) {
    const at = html.index + html[0].length;
    return source.slice(0, at) + snippet + source.slice(at);
  }
  const doctype = source.match(/^\s*<!DOCTYPE[^>]*>/i);
  if (doctype) {
    const at = doctype[0].length;
    return source.slice(0, at) + snippet + source.slice(at);
  }
  return snippet + source;
}

/**
 * 편집 중 미리보기용 srcdoc에 오류 보고 스크립트를 끼운다. 저장값에는 넣지 않는다.
 * <head> 바로 뒤 → <html> 바로 뒤 → 문서 맨 앞 순으로 넣는다.
 */
export function injectCanvasErrorReporter(srcDoc: string): string {
  return insertIntoHead(srcDoc, CANVAS_ERROR_REPORTER);
}

/**
 * "내용에 맞춤" 캔버스가 내용 높이(kind "size", h)를 부모에게 알리는 스크립트.
 * body 크기가 바뀔 때마다(ResizeObserver) 잠깐 모아 한 번, 2px 넘게 바뀐 경우만 보낸다.
 * 높이는 body 아래 끝 + 아래 여백(문서 기준)이라 내용이 줄면 같이 줄어든다.
 */
const CANVAS_SIZE_REPORTER = `<script>(function(){var last=-1,t=0;var m=function(){var b=document.body;if(!b)return;var cs=getComputedStyle(b);var h=Math.ceil(b.getBoundingClientRect().bottom+window.scrollY+(parseFloat(cs.marginBottom)||0));if(Math.abs(h-last)<2)return;last=h;try{parent.postMessage({type:"${CANVAS_ERROR_MESSAGE}",kind:"size",h:h},"*")}catch(_){}};var q=function(){if(t)return;t=setTimeout(function(){t=0;m()},50)};var w=function(){if(window.ResizeObserver&&document.body)new ResizeObserver(q).observe(document.body);q()};if(document.body)w();else document.addEventListener("DOMContentLoaded",w);window.addEventListener("load",q)})();</script>`;

/** 내용에 맞춤 캔버스의 미리보기 srcdoc에 높이 보고 스크립트를 끼운다(저장값에는 넣지 않음). */
export function injectCanvasSizeReporter(srcDoc: string): string {
  return insertIntoHead(srcDoc, CANVAS_SIZE_REPORTER);
}

export function canvasByteSize(srcDoc: string): number {
  return new Blob([srcDoc]).size;
}

export function payloadFromAttrs(attrs: {
  title?: string;
  html?: string;
  css?: string;
  javascript?: string;
  content?: string;
}): CanvasPayload {
  const hasSplit =
    attrs.html != null || attrs.css != null || attrs.javascript != null;
  if (hasSplit) {
    const html = attrs.html ?? "";
    const css = attrs.css ?? "";
    const javascript = attrs.javascript ?? "";
    const title = attrs.title?.trim();
    if (html || css || javascript || title) {
      const fromHtml = parseCanvasJson(html) || tryParseLeakedCanvas(html);
      if (fromHtml) {
        const resolvedTitle = title || fromHtml.title;
        return {
          v: 1,
          ...(resolvedTitle ? { title: resolvedTitle } : {}),
          html: fromHtml.html,
          css: css.trim() ? css : fromHtml.css,
          javascript: javascript.trim() ? javascript : fromHtml.javascript,
        };
      }
      return {
        v: 1,
        ...(title ? { title } : {}),
        html,
        css,
        javascript,
      };
    }
  }
  return parseCanvasContent(attrs.content || "");
}

export function srcDocFromCodeAttrs(attrs: {
  title?: string;
  html?: string;
  css?: string;
  javascript?: string;
  content?: string;
}): string {
  return buildCanvasSrcDoc(payloadFromAttrs(attrs));
}

export function attrsFromPayload(
  payload: CanvasPayload,
  height = 0
): HtmlEmbedCodeAttrs {
  const html = flattenCanvasToHtml(payload);
  const title = payload.title?.trim() || titleFromHtml(html);
  return {
    embedType: "code",
    height,
    ...(title ? { title } : {}),
    html,
    css: "",
    javascript: "",
    content: html,
  };
}

/**
 * 코드 임베드 입력(분리된 html/css/js 또는 펜스 본문)을
 * 저장용 속성(한 HTML 문서)으로 정규화한다.
 */
export function normalizeEmbedCodeAttrs(options: {
  content?: string;
  height?: number;
  title?: string;
  html?: string;
  css?: string;
  javascript?: string;
}): HtmlEmbedCodeAttrs {
  const height = options.height ?? 0;
  const hasSplit =
    options.html != null || options.css != null || options.javascript != null;
  const payload: CanvasPayload = hasSplit
    ? {
        v: 1,
        ...(options.title?.trim() ? { title: options.title.trim() } : {}),
        html: options.html ?? "",
        css: options.css ?? "",
        javascript: options.javascript ?? "",
      }
    : parseCanvasContent(options.content || "");
  if (!payload.title && options.title?.trim()) {
    payload.title = options.title.trim();
  }
  return attrsFromPayload(payload, height);
}

/** DOMPurify 전에 인터랙티브 펜스를 빼 두기 위한 치환 */
export function preserveInteractiveFences(content: string): {
  withPlaceholders: string;
  preserved: string[];
} {
  const preserved: string[] = [];
  const withPlaceholders = content.replace(INTERACTIVE_FENCE_RE, (match) => {
    preserved.push(match);
    return `__HTMLAPP_PRESERVE_${preserved.length - 1}__`;
  });
  return { withPlaceholders, preserved };
}

export function restoreInteractiveFences(
  sanitized: string,
  preserved: string[]
): string {
  return preserved.reduce(
    (acc, block, i) => acc.replace(`__HTMLAPP_PRESERVE_${i}__`, block),
    sanitized
  );
}

export function parseFenceLanguage(
  className?: string
): { kind: "html-app" | "canvas"; height?: number } | null {
  const match = /language-(html-app|canvas)(?::(\d+|auto))?/.exec(className || "");
  if (!match) return null;
  const height = match[2] ? parseFenceHeight(match[2]) : undefined;
  return {
    kind: match[1] as "html-app" | "canvas",
    ...(height ? { height } : {}),
  };
}

/** 앞뒤가 같은 부분을 빼고 실제로 바뀐 구간만 돌려준다. */
export function minimalTextChange(before: string, after: string) {
  const max = Math.min(before.length, after.length);
  let start = 0;
  while (start < max && before[start] === after[start]) start += 1;
  let end = 0;
  while (
    end < max - start &&
    before[before.length - 1 - end] === after[after.length - 1 - end]
  ) {
    end += 1;
  }
  return {
    from: start,
    to: before.length - end,
    insert: after.slice(start, after.length - end),
  };
}
