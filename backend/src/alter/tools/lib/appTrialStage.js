/**
 * 웹 앱을 열어 볼 가짜 화면(tools/lib/appTrial.js). 서버에서 부르지 않는다: 이 파일의 글을 그대로 읽어 QuickJS 안에서 돌린다.
 * 그래서 다른 파일을 가져오거나 바깥 이름을 쓰지 않는다. 돌려주는 값은 멈춘 까닭이고, 끝까지 돌면 ""이다.
 */
export const stage = (html, code) => {
  const world = globalThis;
  // 모르는 것은 무엇이든 되는 빈 값. 가짜 화면이 모자라서 나는 오류를 앱의 고장으로 잡지 않는다.
  const any = new Proxy(function () {}, {
    get: (_, key) => (key === Symbol.toPrimitive ? () => "" : key === Symbol.iterator ? [][Symbol.iterator].bind([]) : key === "length" ? 0 : any),
    set: () => true,
    has: () => true,
    apply: () => any,
    construct: () => any,
  });
  const listed = () => new Proxy([], { get: (list, key) => (key in list ? list[key] : typeof key === "string" && /^\d+$/.test(key) ? element("") : undefined) });
  const heard = [];
  const element = (id, start) => {
    const held = Object.assign({ id, value: "", textContent: "", innerHTML: "", innerText: "", className: "", checked: false, disabled: false, width: 300, height: 300, clientWidth: 300, clientHeight: 300, offsetWidth: 300, offsetHeight: 300, children: listed(), childNodes: listed(), firstChild: null, lastChild: null, firstElementChild: null }, start);
    held.addEventListener = (type, fn) => { if (typeof fn === "function") heard.push({ id, type, fn }); };
    held.querySelectorAll = held.getElementsByTagName = held.getElementsByClassName = () => listed();
    held.querySelector = held.closest = () => element("");
    // 고르기 목록은 처음 넣은 항목이 골라져 있다. 이 값으로 자료를 찾는 앱이 많다.
    const take = (...added) => { for (const one of added) if (["OPTION", "OPTGROUP"].includes(one?.tagName) && held.value === "") held.value = String(one.value === "" ? one.textContent : one.value); return added[0]; };
    held.appendChild = held.append = held.add = held.replaceChildren = held.prepend = take;
    held.getBoundingClientRect = () => ({ left: 0, top: 0, right: 300, bottom: 300, width: 300, height: 300, x: 0, y: 0 });
    const shell = new Proxy(held, {
      get: (own, key) => (key in own ? own[key] : key === Symbol.toPrimitive ? () => "[object HTMLElement]" : typeof key === "symbol" ? undefined : any),
      set: (own, key, value) => {
        own[key] = value;
        const option = key === "innerHTML" && String(value).match(/<option\b(?:[^>]*?\bvalue\s*=\s*["']?([^"'>]*))?[^>]*>([^<]*)/i);
        if (option) own.value = option[1] ?? option[2];
        if (key === "onclick" && typeof value === "function") heard.push({ id, type: "click", fn: value });
        return true;
      },
    });
    held.lastElementChild = shell; // 방금 넣은 묶음(optgroup)에 이어 넣는 앱
    return shell;
  };

  // 처음 화면에 보이는 단추의 id(문서 차례)와, id마다 처음 값
  const shown = [];
  const starts = {};
  const open = [];
  const hides = (attrs) => /\shidden(?=[\s=>/]|$)|class\s*=\s*["'][^"']*\bhidden\b|display\s*:\s*none/i.test(attrs);
  const bare = html.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, "");
  for (const [, shut, name, attrs] of bare.matchAll(/<(\/?)([a-z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi)) {
    const tag = name.toLowerCase();
    if (shut) {
      const at = open.map((one) => one.tag).lastIndexOf(tag);
      if (at >= 0) open.length = at;
      continue;
    }
    const id = (attrs.match(/\sid\s*=\s*["']?([^"'\s>]+)/i) || [])[1];
    const value = (attrs.match(/\svalue\s*=\s*["']([^"']*)/i) || [])[1];
    const hidden = hides(attrs) || open.some((one) => one.hidden);
    if (id) starts[id] = value === undefined ? {} : { value };
    if (id && tag === "button" && !hidden) shown.push(id);
    const list = open.filter((one) => one.tag === "select").at(-1);
    if (tag === "option" && list?.id && starts[list.id].value === undefined) starts[list.id].value = value ?? "";
    if (!/^(br|hr|img|input|meta|link|source|col|wbr|area|base|embed|track)$/.test(tag) && !attrs.endsWith("/")) open.push({ tag, id, hidden });
  }

  const byId = {};
  const find = (id) => (byId[id] ||= element(id, starts[id]));
  const storage = () => {
    const kept = new Map();
    return { getItem: (key) => (kept.has(String(key)) ? kept.get(String(key)) : null), setItem: (key, value) => { kept.set(String(key), String(value)); }, removeItem: (key) => { kept.delete(String(key)); }, clear: () => kept.clear(), key: () => null, get length() { return kept.size; } };
  };
  const later = [];
  const wait = (type) => (fn, ms, ...args) => { if (typeof fn === "function") later.push({ type, fn, args }); return later.length; };
  const page = element("");
  page.getElementById = find;
  page.querySelector = (pick) => (/^#[\w-]+$/.test(pick) ? find(pick.slice(1)) : element(""));
  page.createElement = (tag) => element("", { tagName: String(tag).toUpperCase() });
  page.createElementNS = page.createTextNode = page.createDocumentFragment = () => element("");
  page.body = element("");
  page.documentElement = element("");
  page.readyState = "loading";
  const give = (name, value) => Object.defineProperty(world, name, { value, configurable: true, writable: true });
  Object.keys(starts).forEach((id) => { if (/^[A-Za-z_$][\w$]*$/.test(id) && !(id in world)) give(id, find(id)); });
  give("window", world); give("self", world); give("document", page);
  give("localStorage", storage()); give("sessionStorage", storage());
  give("addEventListener", page.addEventListener); give("innerWidth", 360); give("innerHeight", 740); give("devicePixelRatio", 1);
  give("setTimeout", wait("once")); give("setInterval", wait("again")); give("requestAnimationFrame", wait("frame"));
  give("Option", function (text = "", value = text) { return element("", { tagName: "OPTION", textContent: text, value: String(value) }); });
  give("performance", { now: () => Date.now() });
  give("matchMedia", () => ({ matches: false, addEventListener: () => {}, addListener: () => {} }));
  for (const name of "clearTimeout clearInterval cancelAnimationFrame removeEventListener dispatchEvent getComputedStyle scrollTo scroll alert confirm prompt navigator location history screen speechSynthesis SpeechSynthesisUtterance Audio Image AudioContext webkitAudioContext OffscreenCanvas Path2D ResizeObserver MutationObserver IntersectionObserver Event CustomEvent KeyboardEvent MouseEvent Node Element HTMLElement DOMParser Blob URL URLSearchParams FileReader TextEncoder TextDecoder crypto structuredClone queueMicrotask Intl Chart THREE Matter confetti katex renderMathInElement".split(" ")) if (!(name in world)) give(name, any);

  const frames = (rounds) => {
    let clock = Date.now();
    for (let round = 0; round < rounds && later.length; round += 1) {
      clock += 16;
      later.splice(0).forEach((one) => { one.fn(...(one.type === "frame" ? [clock] : one.args)); });
    }
  };
  const lines = code.split("\n");
  let step = "앱을 여는 순간";
  try {
    (0, eval)(code);
    page.readyState = "complete";
    heard.filter((one) => ["DOMContentLoaded", "load"].includes(one.type)).forEach((one) => one.fn(any));
    if (typeof world.onload === "function") world.onload(any);
    step = "첫 화면을 그리는 중";
    frames(8);
    const first = shown.map((id) => heard.find((one) => one.id === id && one.type === "click" && one.fn.length === 0)).find(Boolean);
    if (first) {
      step = `「${first.id}」 단추를 누른 뒤`;
      first.fn();
      frames(8);
    }
    return "";
  } catch (err) {
    const at = Number((String(err?.stack || "").match(/<\w+>:(\d+)/) || [])[1]);
    return `${step} 오류로 멈춥니다: ${err?.name || "Error"}: ${err?.message || err}${lines[at - 1] ? `\n오류가 난 줄: ${lines[at - 1].trim().slice(0, 200)}` : ""}`;
  }
};
