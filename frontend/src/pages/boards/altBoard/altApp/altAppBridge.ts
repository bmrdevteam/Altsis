import { BMR_UI_CSS } from "./bmrUi";
import { parseAppPolicy } from "./appPolicy";

/** 웹앱 iframe과 부모 창 사이의 요청 형식. 문서용 html-app에는 주입하지 않는다. */

export const ALT_APP_REQUEST = "altsis-app-request";
export const ALT_APP_RESPONSE = "altsis-app-response";
export const ALT_APP_EVENT = "altsis-app-event";
export const ALT_APP_HIGHLIGHT = "altsis-app-highlight";
export const ALT_APP_READY = "altsis-app-ready";

/** 앱 iframe만 폼 제출을 허용한다. 부모 origin과 세션 쿠키는 공유하지 않는다. */
export const ALT_APP_IFRAME_SANDBOX = "allow-scripts allow-forms allow-modals";

export const ALT_APP_METHODS = [
  "auth.getUser",
  "context",
  "members",
  "ai.ask",
  "data.select",
  "data.insert",
  "data.update",
  "data.delete",
  "storage.upload",
  "storage.getUrl",
  "storage.delete",
  "camera.capture",
  "geo.current",
  "api.fetch",
  "notify",
  "remind",
  "push.subscribe",
] as const;

export type TAltAppMethod = (typeof ALT_APP_METHODS)[number];

const TOKEN_RE = /^[a-f0-9]{32}$/i;
const MAX_REQUEST_BYTES = 9 * 1024 * 1024;

export function createAltAppToken(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function readAltAppRequest(
  data: unknown,
  token: string
): { requestId: string; method: TAltAppMethod; payload: Record<string, unknown> } | null {
  if (!data || typeof data !== "object") return null;
  const message = data as Record<string, unknown>;
  if (message.type !== ALT_APP_REQUEST || message.token !== token) return null;
  if (!TOKEN_RE.test(token)) return null;
  if (typeof message.requestId !== "string" || message.requestId.length > 40) return null;
  if (!ALT_APP_METHODS.includes(message.method as TAltAppMethod)) return null;
  const payload =
    message.payload && typeof message.payload === "object"
      ? (message.payload as Record<string, unknown>)
      : {};
  try {
    if (JSON.stringify(payload).length > MAX_REQUEST_BYTES) return null;
  } catch {
    return null;
  }
  return { requestId: message.requestId, method: message.method as TAltAppMethod, payload };
}

const BRIDGE_CODES = new Set(["FORBIDDEN", "NOT_FOUND", "VALIDATION", "QUOTA", "TIMEOUT", "ERROR"]);
const QUOTA_CODES = new Set(["QUOTA", "AI_USAGE_LIMIT_EXCEEDED", "ACADEMY_TOKEN_LIMIT"]);

/** 앱이 거절 이유를 문자열 말고 코드로 나누게 한다. */
export function bridgeErrorParts(error: unknown): { message: string; code: string } {
  const err = error as {
    message?: string;
    code?: string;
    status?: number;
    response?: { status?: number; data?: { message?: string; code?: string } };
  };
  const message = err?.response?.data?.message || err?.message || "요청이 거절되었습니다.";
  const raw = String(err?.response?.data?.code || err?.code || "");
  if (QUOTA_CODES.has(raw)) return { message, code: "QUOTA" };
  if (BRIDGE_CODES.has(raw)) return { message, code: raw };
  const status = err?.response?.status || err?.status;
  if (status === 403) return { message, code: "FORBIDDEN" };
  if (status === 404) return { message, code: "NOT_FOUND" };
  if (status === 400 || status === 413) return { message, code: "VALIDATION" };
  if (status === 429) return { message, code: "QUOTA" };
  return { message, code: "ERROR" };
}

export function buildAltAppGuestScript(token: string): string {
  const safeToken = token.replace(/[^a-f0-9]/gi, "");
  return `<script>
(function () {
  var TOKEN = "${safeToken}";
  var pending = {};
  var seq = 0;
  var listeners = {};
  function reply(event) {
    var data = event.data || {};
    if (data.token !== TOKEN) return;
    if (data.type === "${ALT_APP_RESPONSE}") {
      var item = pending[data.requestId];
      if (!item) return;
      delete pending[data.requestId];
      if (data.ok) item.resolve(data.result);
      else {
        var error = new Error(data.message || "요청이 거절되었습니다.");
        error.code = data.code || "ERROR";
        item.reject(error);
      }
    }
    if (data.type === "${ALT_APP_EVENT}") {
      var key = (data.record && data.record.collection) + ":" + data.event;
      (listeners[key] || []).forEach(function (handler) { handler(data.record); });
    }
    if (data.type === "${ALT_APP_HIGHLIGHT}") {
      var nodes = [];
      (data.selectors || []).forEach(function (selector) {
        try {
          document.querySelectorAll(selector).forEach(function (node) { nodes.push(node); });
        } catch (error) {}
      });
      if (!nodes.length) {
        var fallback = document.querySelector("main") || document.body;
        if (fallback) nodes.push(fallback);
      }
      nodes.forEach(function (node) { node.setAttribute("data-altsis-changed", "1"); });
      if (nodes[0] && nodes[0].scrollIntoView) nodes[0].scrollIntoView({ block: "center", behavior: "smooth" });
      setTimeout(function () {
        nodes.forEach(function (node) { node.removeAttribute("data-altsis-changed"); });
      }, 1500);
    }
  }
  window.addEventListener("message", reply);
  parent.postMessage({ type: "${ALT_APP_READY}", token: TOKEN }, "*");
  function call(method, payload) {
    var requestId = String(++seq);
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () {
        if (!pending[requestId]) return;
        delete pending[requestId];
        var error = new Error("응답이 없습니다. 다시 시도해 주세요.");
        error.code = "TIMEOUT";
        reject(error);
      }, 15000);
      pending[requestId] = {
        resolve: function (value) { clearTimeout(timer); resolve(value); },
        reject: function (error) { clearTimeout(timer); reject(error); }
      };
      parent.postMessage({ type: "${ALT_APP_REQUEST}", token: TOKEN, requestId: requestId, method: method, payload: payload || {} }, "*");
    });
  }
  function from(collection) {
    return {
      select: function (query) { return call("data.select", { collection: collection, query: query || {} }); },
      insert: function (data) { return call("data.insert", { collection: collection, data: data || {} }); },
      update: function (id, data) { return call("data.update", { collection: collection, id: id, data: data || {} }); },
      delete: function (id) { return call("data.delete", { collection: collection, id: id }); },
      on: function (event, handler) {
        var key = collection + ":" + event;
        listeners[key] = listeners[key] || [];
        listeners[key].push(handler);
        return function () {
          listeners[key] = listeners[key].filter(function (item) { return item !== handler; });
        };
      }
    };
  }
  window.altsis = {
    auth: { getUser: function () { return call("auth.getUser", {}); } },
    context: function () { return call("context", {}); },
    members: function () { return call("members", {}); },
    ai: { ask: function (prompt) { return call("ai.ask", { prompt: String(prompt || "") }); } },
    data: {
      select: function (collection, query) { return from(collection).select(query); },
      insert: function (collection, data) { return from(collection).insert(data); },
      update: function (collection, id, data) { return from(collection).update(id, data); },
      delete: function (collection, id) { return from(collection).delete(id); },
      subscribe: function (collection, event, handler) { return from(collection).on(event, handler); }
    },
    storage: {
      upload: function (file, meta) {
        meta = meta || {};
        return file.arrayBuffer().then(function (buffer) {
          return call("storage.upload", {
            name: file.name,
            type: file.type,
            buffer: buffer,
            purpose: meta.purpose || "upload",
            recordId: meta.recordId || "",
            fieldKey: meta.fieldKey || ""
          });
        });
      },
      getUrl: function (fileId) { return call("storage.getUrl", { fileId: fileId }); },
      delete: function (fileId) { return call("storage.delete", { fileId: fileId }); }
    },
    camera: { capture: function () { return call("camera.capture", {}); } },
    geo: { current: function () { return call("geo.current", {}); } },
    api: { fetch: function (provider, params) { return call("api.fetch", { provider: provider, params: params || {} }); } },
    notify: function (target, message) { return call("notify", { target: target, message: String(message || "") }); },
    remind: function (input) { return call("remind", input || {}); },
    push: { subscribe: function () { return call("push.subscribe", {}); } },
    from: from
  };
  function showKoDate(input) {
    if (!input || input.dataset.koDate) return;
    input.dataset.koDate = "1";
    var text = document.createElement("input");
    text.type = "text";
    text.inputMode = "numeric";
    text.placeholder = "YYYY.MM.DD";
    text.className = input.className;
    text.required = input.required;
    text.setAttribute("aria-label", input.getAttribute("aria-label") || input.name || "날짜");
    var toKo = function (iso) {
      var parts = String(iso || "").split("-");
      return parts.length === 3 && parts[0] ? parts[0] + "." + parts[1] + "." + parts[2] : "";
    };
    var toIso = function (value) {
      var match = /^(\\d{4})\\.(\\d{2})\\.(\\d{2})$/.exec(String(value || "").trim());
      return match ? match[1] + "-" + match[2] + "-" + match[3] : "";
    };
    text.value = toKo(input.value);
    input.type = "hidden";
    input.after(text);
    text.addEventListener("change", function () {
      input.value = toIso(text.value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }
  function watchDates() {
    document.querySelectorAll("input[type=date]").forEach(showKoDate);
  }
  if (document.documentElement) document.documentElement.lang = "ko";
  watchDates();
  new MutationObserver(watchDates).observe(document.documentElement, { childList: true, subtree: true });
})();
</script>`;
}

const LIB_ASSETS: Record<string, { scripts: string[]; styles: string[] }> = {
  icons: { scripts: ["/altsis-libs/icons.js"], styles: [] },
  chart: { scripts: ["/altsis-libs/chart.min.js"], styles: [] },
  three: { scripts: ["/altsis-libs/three.min.js"], styles: [] },
  confetti: { scripts: ["/altsis-libs/confetti.min.js"], styles: [] },
  katex: { scripts: ["/altsis-libs/katex.min.js"], styles: ["/altsis-libs/katex.min.css"] },
  highlight: { scripts: ["/altsis-libs/highlight.min.js"], styles: [] },
  leaflet: { scripts: ["/altsis-libs/leaflet.js"], styles: ["/altsis-libs/leaflet.css"] },
};

function safeOrigin(origin?: string) {
  const text = String(origin || "").replace(/\/$/, "");
  if (!/^https?:\/\/[a-z0-9.:-]+$/i.test(text)) return "";
  return text;
}

/** iframe srcdoc용 CSP. 스크립트와 글꼴은 우리 주소만 허용한다. */
export function buildAltAppCsp(origin: string, leaflet: boolean) {
  const scriptSrc = ["'unsafe-inline'", origin].filter(Boolean).join(" ");
  const styleSrc = ["'unsafe-inline'", origin].filter(Boolean).join(" ");
  const fontSrc = ["data:", origin].filter(Boolean).join(" ");
  const images = ["data:", "blob:", "https:"];
  if (leaflet) images.push("https://tile.openstreetmap.org");
  return `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${scriptSrc}; style-src ${styleSrc}; img-src ${images.join(" ")}; media-src data: blob:; font-src ${fontSrc}; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-src 'none'; object-src 'none'">`;
}

function fontStyle(origin: string) {
  if (!origin) return "";
  return `<style id="altsis-fonts">@font-face{font-family:Pretendard;src:url("${origin}/altsis-libs/fonts/pretendard-regular.woff2") format("woff2");font-weight:100 900;font-display:swap;}@font-face{font-family:Figtree;src:url("${origin}/altsis-libs/fonts/figtree-latin.woff2") format("woff2");font-weight:100 900;font-display:swap;}</style>`;
}

export const ALT_APP_HIGHLIGHT_STYLE =
  `<style>@keyframes altsis-pulse{0%{outline-color:#f59e0b}70%{outline-color:#f59e0b}100%{outline-color:transparent}}[data-altsis-changed]{outline:3px solid #f59e0b;outline-offset:4px;border-radius:8px;box-shadow:0 0 0 4px rgba(245,158,11,.35)}</style>`;

export const ALT_APP_BMR_STYLE = `<style id="bmr-ui">${BMR_UI_CSS}</style>`;

export function injectAltAppBridge(html: string, token: string, options?: { origin?: string }): string {
  const origin = safeOrigin(options?.origin);
  const policy = parseAppPolicy(html || "");
  const headBits = [
    buildAltAppCsp(origin, policy.libs.includes("leaflet")),
    fontStyle(origin),
    ALT_APP_BMR_STYLE,
    ALT_APP_HIGHLIGHT_STYLE,
    ...policy.libs.flatMap((id) => (LIB_ASSETS[id]?.styles || []).map((file) => (
      origin ? `<link rel="stylesheet" href="${origin}${file}">` : ""
    ))),
  ].join("");
  const libScripts = origin
    ? policy.libs.flatMap((id) => LIB_ASSETS[id]?.scripts || []).map((file) => `<script src="${origin}${file}"></script>`).join("")
    : "";
  const script = `${libScripts}${buildAltAppGuestScript(token)}`;
  let next = html || "";
  if (/<head[^>]*>/i.test(next)) {
    next = next.replace(/<head[^>]*>/i, (open) => `${open}${headBits}`);
  } else if (/<html[^>]*>/i.test(next)) {
    next = next.replace(/<html[^>]*>/i, (open) => `${open}<head>${headBits}</head>`);
  } else {
    next = `<head>${headBits}</head>${next}`;
  }
  if (/<body[^>]*>/i.test(next)) {
    return next.replace(/<body[^>]*>/i, (open) => `${open}${script}`);
  }
  return `${script}${next}`;
}
