import { BMR_UI_CSS } from "./bmrUi";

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
      else item.reject(new Error(data.message || "요청이 거절되었습니다."));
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
        reject(new Error("응답이 없습니다. 다시 시도해 주세요."));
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
    from: from
  };
})();
</script>`;
}

/** iframe srcdoc용 CSP. 외부 네트워크·폼 제출을 막아 데이터 유출을 막는다. */
export const ALT_APP_CSP_META =
  `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob: https:; media-src data: blob: https:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-src 'none'; object-src 'none'">`;

export const ALT_APP_HIGHLIGHT_STYLE =
  `<style>@keyframes altsis-pulse{0%{outline-color:#f59e0b}70%{outline-color:#f59e0b}100%{outline-color:transparent}}[data-altsis-changed]{outline:3px solid #f59e0b;outline-offset:4px;border-radius:8px;box-shadow:0 0 0 4px rgba(245,158,11,.35)}</style>`;

export const ALT_APP_BMR_STYLE = `<style id="bmr-ui">${BMR_UI_CSS}</style>`;

export function injectAltAppBridge(html: string, token: string): string {
  const script = buildAltAppGuestScript(token);
  let next = html || "";
  if (/<head[^>]*>/i.test(next)) {
    next = next.replace(/<head[^>]*>/i, (open) => `${open}${ALT_APP_CSP_META}${ALT_APP_BMR_STYLE}${ALT_APP_HIGHLIGHT_STYLE}`);
  } else if (/<html[^>]*>/i.test(next)) {
    next = next.replace(/<html[^>]*>/i, (open) => `${open}<head>${ALT_APP_CSP_META}${ALT_APP_BMR_STYLE}${ALT_APP_HIGHLIGHT_STYLE}</head>`);
  } else {
    next = `<head>${ALT_APP_CSP_META}${ALT_APP_BMR_STYLE}${ALT_APP_HIGHLIGHT_STYLE}</head>${next}`;
  }
  if (/<body[^>]*>/i.test(next)) {
    return next.replace(/<body[^>]*>/i, (open) => `${open}${script}`);
  }
  return `${script}${next}`;
}
