import i18n from "i18n";
import {
  applyCanvasTitle,
  attrsFromPayload,
  buildCanvasSrcDoc,
  canvasByteSize,
  CANVAS_HTML_STARTER,
  CANVAS_IFRAME_SANDBOX,
  CANVAS_MAX_BYTES,
  CANVAS_MIN_HEIGHT,
  DEFAULT_CANVAS_HEIGHT,
  effectiveCanvasHeight,
  injectCanvasErrorReporter,
  CANVAS_ERROR_MESSAGE,
  CANVAS_MAX_REPORTS,
  parseCanvasReport,
  minimalTextChange,
  parseFenceHeight,
  parseFenceLanguage,
  serializeCodeEmbed,
  repairCanvasMarkdown,
  injectCanvasSizeReporter,
  parseCanvasFrameSignal,
  CANVAS_HEIGHT_AUTO,
  canvasRestoreScrollMessage,
  emptyCanvasPayload,
  flattenCanvasToHtml,
  isCompleteHtmlDocument,
  isLegacyHtmlApp,
  parseCanvasContent,
  payloadFromAttrs,
  preserveInteractiveFences,
  restoreInteractiveFences,
  serializeCanvasFence,
  serializeCanvasPayload,
  shouldSerializeAsCanvas,
  srcDocFromCodeAttrs,
  titleFromHtml,
} from "./canvasModel";

describe("canvasModel", () => {
  test("assembles html, css, and javascript into srcdoc", () => {
    const src = buildCanvasSrcDoc({
      v: 1,
      title: "데모",
      html: "<p id='n'>hi</p>",
      css: "p { color: red; }",
      javascript: "document.getElementById('n').textContent='ok';",
    });
    expect(src).toContain("<!DOCTYPE html>");
    expect(src).toContain("<p id='n'>hi</p>");
    expect(src).toContain("p { color: red; }");
    expect(src).toContain("document.getElementById('n').textContent='ok';");
    expect(src).toContain("<title>데모</title>");
  });

  test("passes through a complete legacy HTML document when css/js are empty", () => {
    const html = "<!DOCTYPE html><html><body><h1>old</h1></body></html>";
    expect(isCompleteHtmlDocument(html)).toBe(true);
    expect(
      buildCanvasSrcDoc({ v: 1, html, css: "", javascript: "" })
    ).toBe(html);
  });

  test("wraps a fragment even if it is legacy html-app", () => {
    const src = buildCanvasSrcDoc({
      v: 1,
      html: "<div>조각</div>",
      css: "",
      javascript: "",
    });
    expect(src).toContain("<!DOCTYPE html>");
    expect(src).toContain("<div>조각</div>");
  });

  test("escapes closing script/style tags in user code", () => {
    const src = buildCanvasSrcDoc({
      v: 1,
      html: "<div></div>",
      css: "/* </style> */",
      javascript: "const x = '</script>';",
    });
    expect(src).toContain("<\\/style");
    expect(src).toContain("<\\/script");
    expect(src).not.toContain("/* </style> */");
    expect(src).not.toContain("const x = '</script>';");
  });

  test("parses canvas JSON and treats raw HTML as legacy", () => {
    const payload = {
      v: 1 as const,
      title: "탐험",
      html: "<div>a</div>",
      css: "div{color:blue}",
      javascript: "1+1",
    };
    const json = serializeCanvasPayload(payload);
    expect(parseCanvasContent(json)).toEqual(payload);
    expect(isLegacyHtmlApp(json)).toBe(false);

    const legacy = "<div>hello</div>";
    expect(isLegacyHtmlApp(legacy)).toBe(true);
    expect(parseCanvasContent(legacy)).toEqual({
      v: 1,
      html: legacy,
      css: "",
      javascript: "",
    });
  });

  test("falls back when JSON is invalid or not a canvas shape", () => {
    expect(parseCanvasContent("{not-json")).toEqual({
      v: 1,
      html: "{not-json",
      css: "",
      javascript: "",
    });
    expect(parseCanvasContent('{"foo":1}')).toEqual({
      v: 1,
      html: '{"foo":1}',
      css: "",
      javascript: "",
    });
    expect(parseCanvasContent("")).toEqual({
      v: 1,
      html: "",
      css: "",
      javascript: "",
    });
  });

  test("accepts js alias and ignores non-string fields", () => {
    expect(parseCanvasContent('{"v":1,"html":"<p>","js":"alert(1)"}')).toEqual({
      v: 1,
      html: "<p>",
      css: "",
      javascript: "alert(1)",
    });
  });

  test("flattens split css/js into one HTML document", () => {
    const flat = flattenCanvasToHtml({
      v: 1,
      title: "데모",
      html: "<p id='n'>hi</p>",
      css: "p { color: red; }",
      javascript: "document.getElementById('n').textContent='ok';",
    });
    expect(flat).toContain("<!DOCTYPE html>");
    expect(flat).toContain("<p id='n'>hi</p>");
    expect(flat).toContain("p { color: red; }");
    expect(flat).toContain("document.getElementById('n').textContent='ok';");
    expect(flat).toContain("<title>데모</title>");
    expect(shouldSerializeAsCanvas({
      v: 1,
      html: "<p/>",
      css: "p{}",
      javascript: "",
    })).toBe(true);
  });

  test("serializes flattened html-app even when css/js/title exist", () => {
    const withCss = {
      v: 1 as const,
      html: "<div/>",
      css: "div{}",
      javascript: "",
    };
    const fenced = serializeCodeEmbed(withCss, 500);
    expect(fenced.startsWith("```html-app:500\n")).toBe(true);
    expect(fenced).toContain("<style>div{}</style>");
    expect(fenced).not.toContain("```canvas");

    const titled = {
      v: 1 as const,
      title: "이름",
      html: "<div/>",
      css: "",
      javascript: "",
    };
    expect(shouldSerializeAsCanvas(titled)).toBe(false);
    const titledFence = serializeCodeEmbed(titled, 300);
    expect(titledFence.startsWith("```html-app:300\n")).toBe(true);
    expect(titledFence).toContain("<title>이름</title>");

    const legacyOnly = { v: 1 as const, html: "<div/>", css: "", javascript: "" };
    expect(shouldSerializeAsCanvas(legacyOnly)).toBe(false);
    expect(serializeCodeEmbed(legacyOnly, 300)).toBe(
      "```html-app:300\n" + flattenCanvasToHtml(legacyOnly) + "\n```"
    );
  });

  test("round-trips attrs and reports assembled size", () => {
    const payload = emptyCanvasPayload("첫 캔버스");
    expect(payload.html).toBe("");
    expect(payload.css).toBe("");
    expect(payload.javascript).toBe("");
    const attrs = attrsFromPayload(payload, 500);
    expect(attrs.embedType).toBe("code");
    expect(attrs.height).toBe(500);
    expect(attrs.title).toBe("첫 캔버스");
    expect(attrs.css).toBe("");
    expect(attrs.javascript).toBe("");
    expect(attrs.html).toContain("<!DOCTYPE html>");
    expect(attrs.html).toContain("<title>첫 캔버스</title>");
    expect(payloadFromAttrs(attrs).title).toBe("첫 캔버스");
    expect(payloadFromAttrs(attrs).css).toBe("");
    expect(payloadFromAttrs(attrs).javascript).toBe("");

    const src = srcDocFromCodeAttrs(attrs);
    const size = canvasByteSize(src);
    expect(src).toContain("<!DOCTYPE html>");
    expect(size).toBeGreaterThan(0);
    expect(size).toBeLessThan(CANVAS_MAX_BYTES);
    expect(canvasByteSize("")).toBe(0);
  });

  test("empty canvas without title is saveable", () => {
    const payload = emptyCanvasPayload();
    expect(payload).toEqual({
      v: 1,
      html: "",
      css: "",
      javascript: "",
    });
    expect(shouldSerializeAsCanvas(payload)).toBe(false);
    expect(serializeCodeEmbed(payload, 500)).toBe("```html-app:500\n\n```");
    expect(canvasByteSize(buildCanvasSrcDoc(payload))).toBeLessThan(
      CANVAS_MAX_BYTES
    );
  });

  test("payloadFromAttrs reads legacy content when split fields are empty", () => {
    expect(
      payloadFromAttrs({ content: "<section>old</section>" })
    ).toEqual({
      v: 1,
      html: "<section>old</section>",
      css: "",
      javascript: "",
    });
  });

  test("preserves html-app and canvas fences with height suffix", () => {
    const content = [
      "# 제목",
      "```html-app:400",
      "<script>1</script>",
      "```",
      "중간",
      "```canvas",
      '{"v":1,"html":"<div/>","css":"","javascript":""}',
      "```",
    ].join("\n");
    const { withPlaceholders, preserved } = preserveInteractiveFences(content);
    expect(preserved).toHaveLength(2);
    expect(preserved[0]).toContain("html-app:400");
    expect(preserved[1]).toContain("```canvas");
    expect(withPlaceholders).toContain("__HTMLAPP_PRESERVE_0__");
    expect(withPlaceholders).toContain("__HTMLAPP_PRESERVE_1__");
    expect(withPlaceholders).not.toContain("<script>");
    expect(restoreInteractiveFences(withPlaceholders, preserved)).toBe(content);
  });

  test("does not put canvas JSON into srcdoc", () => {
    const payload = {
      v: 1 as const,
      title: "HTML로 만든 타이머 화면",
      html: "<!DOCTYPE html>\n<html><body><h1>타이머</h1></body></html>",
      css: "",
      javascript: "",
    };
    const json = serializeCanvasPayload(payload);
    const fromJson = parseCanvasContent(json);
    expect(fromJson.html).toBe(payload.html);
    const src = buildCanvasSrcDoc(fromJson);
    expect(src).not.toContain('{"v":1');
    expect(src).toContain("<h1>타이머</h1>");

    const fromFence = parseCanvasContent(serializeCanvasFence(payload));
    expect(fromFence.html).toBe(payload.html);
    expect(buildCanvasSrcDoc(fromFence)).not.toContain('{"v":1');
  });

  test("unwraps canvas JSON stored in the html field", () => {
    const inner = {
      v: 1 as const,
      title: "타이머",
      html: "<!DOCTYPE html><html><body><h1>타이머</h1></body></html>",
      css: "",
      javascript: "",
    };
    const json = serializeCanvasPayload(inner);
    const doubled = serializeCanvasPayload({
      v: 1,
      html: json,
      css: "",
      javascript: "",
      title: inner.title,
    });
    expect(parseCanvasContent(doubled).html).toBe(inner.html);
    expect(buildCanvasSrcDoc(parseCanvasContent(doubled))).not.toContain(
      '{"v":1'
    );
    expect(
      payloadFromAttrs({ html: json, css: "", javascript: "" }).html
    ).toBe(inner.html);
  });

  test("repairCanvasMarkdown restores leaked and sliced canvas JSON", () => {
    const payload = {
      v: 1 as const,
      title: "HTML로 만든 타이머 화면",
      html: "<!DOCTYPE html><html><body><h1>타이머</h1></body></html>",
      css: "",
      javascript: "",
    };
    const json = serializeCanvasPayload(payload);
    const repairedBare = repairCanvasMarkdown(`${json}\n\`\`\``);
    expect(repairedBare).toContain("```html-app");
    expect(parseCanvasContent(repairedBare).html).toContain("<h1>타이머</h1>");

    const sliced = [
      '{"v":1,"html":"',
      "```html-app",
      "<!DOCTYPE html><html><body><h1>타이머</h1></body></html>",
      '","css":"","javascript":"","title":"HTML로 만든 타이머 화면"}',
      "```",
    ].join("\n");
    const repairedSliced = repairCanvasMarkdown(sliced);
    expect(repairedSliced.trim().startsWith("```")).toBe(true);
    expect(parseCanvasContent(repairedSliced).html).toContain("<h1>타이머</h1>");
    expect(buildCanvasSrcDoc(parseCanvasContent(repairedSliced))).not.toContain(
      '{"v":1'
    );
  });

  test("keeps markdown before a canvas fence", () => {
    const payload = {
      v: 1 as const,
      title: "타이머",
      html: "<h1>타이머</h1>",
      css: "",
      javascript: "",
    };
    const content = [
      "타이머 설명입니다.",
      "",
      serializeCanvasFence(payload),
    ].join("\n");
    const repaired = repairCanvasMarkdown(content);
    expect(repaired).toContain("타이머 설명입니다.");
    expect(repaired).toContain("```html-app");
    expect(parseCanvasContent(repaired.slice(repaired.indexOf("```"))).html).toContain(
      payload.html
    );
  });

  test("preserves canvas fences that use CRLF after the language", () => {
    const json = '{"v":1,"html":"<div/>","css":"","javascript":""}';
    const content = "```canvas\r\n" + json + "\r\n```";
    const { preserved, withPlaceholders } = preserveInteractiveFences(content);
    expect(preserved).toHaveLength(1);
    expect(withPlaceholders).toContain("__HTMLAPP_PRESERVE_0__");
    expect(withPlaceholders).not.toContain("<div/>");
  });

  test("parseFenceLanguage reads html-app and canvas", () => {
    expect(parseFenceLanguage("language-html-app")).toEqual({
      kind: "html-app",
    });
    expect(parseFenceLanguage("language-html-app:700")).toEqual({
      kind: "html-app",
      height: 700,
    });
    expect(parseFenceLanguage("language-canvas:500")).toEqual({
      kind: "canvas",
      height: 500,
    });
    expect(parseFenceLanguage("language-js")).toBeNull();
  });

  test("starter is a complete HTML document with style and script", () => {
    expect(isCompleteHtmlDocument(CANVAS_HTML_STARTER)).toBe(true);
    expect(CANVAS_HTML_STARTER).toContain("<style>");
    expect(CANVAS_HTML_STARTER).toContain("<script>");
    expect(canvasByteSize(CANVAS_HTML_STARTER)).toBeLessThan(CANVAS_MAX_BYTES);
    expect(CANVAS_IFRAME_SANDBOX).toContain("allow-scripts");
    expect(CANVAS_IFRAME_SANDBOX).toContain("allow-modals");
    expect(CANVAS_IFRAME_SANDBOX).not.toContain("allow-same-origin");
  });

  test("applyCanvasTitle and titleFromHtml round-trip", () => {
    const next = applyCanvasTitle(CANVAS_HTML_STARTER, "타이머");
    expect(titleFromHtml(next)).toBe("타이머");
    expect(applyCanvasTitle(next, "").includes("<title></title>")).toBe(true);
  });
});

describe("effectiveCanvasHeight", () => {
  it("0·누락(예전 자동)은 기본 높이로 그린다", () => {
    expect(effectiveCanvasHeight(0)).toBe(DEFAULT_CANVAS_HEIGHT);
    expect(effectiveCanvasHeight(undefined)).toBe(DEFAULT_CANVAS_HEIGHT);
    expect(effectiveCanvasHeight(null)).toBe(DEFAULT_CANVAS_HEIGHT);
  });

  it("최소 높이보다 작으면 최소 높이로 올린다", () => {
    expect(effectiveCanvasHeight(50)).toBe(CANVAS_MIN_HEIGHT);
  });

  it("정상 높이는 그대로 쓴다", () => {
    expect(effectiveCanvasHeight(700)).toBe(700);
  });
});

describe("injectCanvasErrorReporter", () => {
  const doc = `<!DOCTYPE html>\n<html>\n<head>\n<title>t</title>\n</head>\n<body><script>x()</script></body>\n</html>`;

  it("<head> 바로 뒤, 사용자 스크립트보다 앞에 넣는다", () => {
    const out = injectCanvasErrorReporter(doc);
    const reporter = out.indexOf(CANVAS_ERROR_MESSAGE);
    expect(reporter).toBeGreaterThan(out.indexOf("<head>"));
    expect(reporter).toBeLessThan(out.indexOf("x()"));
  });

  it("줄 수를 바꾸지 않아 오류 줄 번호가 그대로다", () => {
    const out = injectCanvasErrorReporter(doc);
    expect(out.split("\n").length).toBe(doc.split("\n").length);
  });

  it("<!DOCTYPE>보다 앞에 넣지 않는다 (호환 모드 방지)", () => {
    const out = injectCanvasErrorReporter("<!DOCTYPE html><p>hi</p>");
    expect(out.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(out).toContain(CANVAS_ERROR_MESSAGE);
  });

  it("조각 HTML이면 맨 앞에 넣는다", () => {
    const out = injectCanvasErrorReporter("<p>hi</p>");
    expect(out.endsWith("<p>hi</p>")).toBe(true);
    expect(out.startsWith("<script>")).toBe(true);
  });
});

/** 끼워 넣은 스크립트 본문을 가짜 parent·console·window로 실행한다. */
function runReporter() {
  const out = injectCanvasErrorReporter("<p></p>");
  const body = out.slice("<script>".length, out.indexOf("</script>"));
  const posted: Record<string, unknown>[] = [];
  const original = jest.fn();
  const fakeConsole: Record<string, unknown> = {
    log: original,
    info: original,
    warn: original,
    error: original,
    debug: original,
  };
  const listeners: Record<string, (e: unknown) => void> = {};
  const fakeWindow = {
    scrollX: 0,
    scrollY: 0,
    scrollTo: jest.fn(),
    addEventListener: (name: string, fn: (e: unknown) => void) => {
      listeners[name] = fn;
    },
  };
  const frames: Array<() => void> = [];
  const later = (fn: () => void) => frames.push(fn);
  const fakeParent = { postMessage: (d: Record<string, unknown>) => posted.push(d) };
  // eslint-disable-next-line no-new-func
  new Function("parent", "console", "window", "setTimeout", body)(
    fakeParent,
    fakeConsole,
    fakeWindow,
    later
  );
  const flushFrames = () => frames.splice(0).forEach((fn) => fn());
  return {
    posted,
    console: fakeConsole as Record<string, (...a: unknown[]) => void>,
    original,
    listeners,
    window: fakeWindow,
    parent: fakeParent,
    flushFrames,
  };
}

describe("미리보기 보고 스크립트", () => {
  it("console 출력을 글자로 바꿔 보내고 원래 console도 부른다", () => {
    const r = runReporter();
    r.console.log("점수", 3, { a: [1] }, undefined, null);
    r.console.warn(new Error("앗"));
    expect(r.posted).toEqual([
      { type: CANVAS_ERROR_MESSAGE, kind: "console", level: "log", message: '점수 3 {"a":[1]} undefined null' },
      { type: CANVAS_ERROR_MESSAGE, kind: "console", level: "warn", message: "Error: 앗" },
    ]);
    expect(r.original).toHaveBeenCalledTimes(2);
  });

  it("순환 참조 객체도 멈추지 않고 보낸다", () => {
    const r = runReporter();
    const loop: Record<string, unknown> = {};
    loop.self = loop;
    r.console.log(loop);
    expect(r.posted[0].message).toBe("[object Object]");
  });

  it("잡히지 않은 오류는 kind error와 줄 번호로 보낸다", () => {
    const r = runReporter();
    r.listeners.error({ message: "x is not defined", lineno: 8 });
    expect(r.posted[0]).toEqual({
      type: CANVAS_ERROR_MESSAGE,
      kind: "error",
      level: "error",
      message: "x is not defined",
      line: 8,
    });
  });

  it(`한 번 실행에 ${CANVAS_MAX_REPORTS}개까지만 보내고, 넘치면 안내를 한 번 보낸다`, () => {
    const r = runReporter();
    for (let i = 0; i < CANVAS_MAX_REPORTS + 50; i += 1) r.console.log(i);
    expect(r.posted).toHaveLength(CANVAS_MAX_REPORTS + 1);
    expect(r.posted[CANVAS_MAX_REPORTS]).toMatchObject({ level: "warn" });
    expect(String(r.posted[CANVAS_MAX_REPORTS].message)).toContain("너무 많아");
  });
});

describe("보고 스크립트의 알림 글은 화면 언어를 따른다", () => {
  afterEach(async () => {
    await i18n.changeLanguage("ko");
  });

  it("한국어 화면에서는 전과 같은 글자", () => {
    const r = runReporter();
    r.listeners.error({ lineno: 2 });
    r.listeners.unhandledrejection({ reason: { message: "$& 실패" } });
    r.console.log(function () {});
    expect(r.posted.map((p) => p.message)).toEqual([
      "스크립트 오류",
      "처리되지 않은 Promise 오류: $& 실패",
      "ƒ (익명)()",
    ]);
    const out = injectCanvasErrorReporter("<p></p>");
    expect(out).toContain(
      'L={"script":"스크립트","link":"스타일·글꼴","css":"CSS 리소스","img":"이미지","image":"이미지","video":"동영상","audio":"오디오","iframe":"iframe","other":"기타"};'
    );
    expect(out.split("\n")).toHaveLength(1);
  });

  it("영어 화면에서는 영어로, 한글이 섞이지 않는다", async () => {
    await i18n.changeLanguage("en");
    const r = runReporter();
    r.listeners.error({ lineno: 2 });
    r.listeners.unhandledrejection({ reason: "boom" });
    for (let i = 0; i < CANVAS_MAX_REPORTS; i += 1) r.console.log(i);
    expect(r.posted[0].message).toBe("Script error");
    expect(r.posted[1].message).toBe("Unhandled promise rejection: boom");
    expect(r.posted[CANVAS_MAX_REPORTS].message).toBe("Too much output. The rest is not shown.");
    expect(injectCanvasErrorReporter("<p></p>")).not.toMatch(/[가-힣]/);
  });
});

describe("미리보기 스크롤 지키기 (보고 스크립트)", () => {
  it("스크롤은 잠깐(80ms)에 한 번만 위치를 알리고, 출력 개수 제한에 넣지 않는다", () => {
    const r = runReporter();
    r.window.scrollY = 120;
    r.listeners.scroll({});
    r.listeners.scroll({});
    r.flushFrames();
    expect(r.posted).toEqual([{ type: CANVAS_ERROR_MESSAGE, kind: "scroll", x: 0, y: 120 }]);
    for (let i = 0; i < CANVAS_MAX_REPORTS + 5; i += 1) r.console.log(i);
    r.window.scrollY = 300;
    r.listeners.scroll({});
    r.flushFrames();
    expect(r.posted[r.posted.length - 1]).toMatchObject({ kind: "scroll", y: 300 });
  });

  it("다시 로드되기 직전(pagehide)에도 지금 위치를 알린다", () => {
    const r = runReporter();
    r.window.scrollY = 77;
    r.listeners.pagehide({});
    expect(r.posted).toEqual([{ type: CANVAS_ERROR_MESSAGE, kind: "scroll", x: 0, y: 77 }]);
  });

  it("로드가 끝나면 ready를 보낸다", () => {
    const r = runReporter();
    r.listeners.load({});
    expect(r.posted).toEqual([{ type: CANVAS_ERROR_MESSAGE, kind: "ready" }]);
  });

  it("부모가 보낸 restore로만 스크롤을 옮긴다", () => {
    const r = runReporter();
    r.listeners.message({ source: {}, data: canvasRestoreScrollMessage(0, 400) });
    r.listeners.message({ source: r.parent, data: { type: "other", kind: "restore", y: 400 } });
    expect(r.window.scrollTo).not.toHaveBeenCalled();
    r.listeners.message({ source: r.parent, data: canvasRestoreScrollMessage(10, 400) });
    expect(r.window.scrollTo).toHaveBeenCalledWith(10, 400);
    r.flushFrames(); // 레이아웃이 늦게 잡히는 경우를 위해 잠시 뒤 한 번 더
    expect(r.window.scrollTo).toHaveBeenCalledTimes(2);
  });
});

describe("parseCanvasFrameSignal", () => {
  it("scroll·ready만 받고 나머지는 null", () => {
    expect(parseCanvasFrameSignal({ type: CANVAS_ERROR_MESSAGE, kind: "scroll", x: 5, y: "40" })).toEqual({
      kind: "scroll",
      x: 5,
      y: 40,
    });
    expect(parseCanvasFrameSignal({ type: CANVAS_ERROR_MESSAGE, kind: "ready" })).toEqual({ kind: "ready" });
    expect(parseCanvasFrameSignal({ type: CANVAS_ERROR_MESSAGE, kind: "console", message: "x" })).toBeNull();
    expect(parseCanvasFrameSignal({ type: "other", kind: "ready" })).toBeNull();
  });

  it("이상한 좌표는 0으로", () => {
    expect(parseCanvasFrameSignal({ type: CANVAS_ERROR_MESSAGE, kind: "scroll", x: "abc", y: -3 })).toEqual({
      kind: "scroll",
      x: 0,
      y: 0,
    });
  });

  it("스크롤·준비 신호는 콘솔 출력으로 보지 않는다", () => {
    expect(parseCanvasReport({ type: CANVAS_ERROR_MESSAGE, kind: "scroll", x: 0, y: 1 })).toBeNull();
    expect(parseCanvasReport({ type: CANVAS_ERROR_MESSAGE, kind: "ready" })).toBeNull();
  });
});

describe("parseCanvasReport", () => {
  it("다른 메시지는 무시한다", () => {
    expect(parseCanvasReport(null)).toBeNull();
    expect(parseCanvasReport("hi")).toBeNull();
    expect(parseCanvasReport({ type: "other", message: "x" })).toBeNull();
  });

  it("console 출력은 그대로, 오류는 줄 번호를 붙인다", () => {
    expect(
      parseCanvasReport({ type: CANVAS_ERROR_MESSAGE, kind: "console", level: "info", message: "안녕" })
    ).toEqual({ kind: "console", level: "info", text: "안녕" });
    expect(
      parseCanvasReport({ type: CANVAS_ERROR_MESSAGE, kind: "error", level: "error", message: "boom", line: 3 })
    ).toEqual({ kind: "error", level: "error", text: "boom · 3번째 줄" });
  });

  it("kind가 없는 예전 형식은 오류로 본다", () => {
    expect(parseCanvasReport({ type: CANVAS_ERROR_MESSAGE, message: "boom" })).toEqual({
      kind: "error",
      level: "error",
      text: "boom",
    });
  });

  it("모르는 level은 error로, 너무 긴 글은 자른다", () => {
    const r = parseCanvasReport({
      type: CANVAS_ERROR_MESSAGE,
      kind: "console",
      level: "trace",
      message: "a".repeat(5000),
    })!;
    expect(r.level).toBe("error");
    expect(r.text.length).toBe(2001);
  });
});

describe("minimalTextChange", () => {
  const apply = (before: string, c: { from: number; to: number; insert: string }) =>
    before.slice(0, c.from) + c.insert + before.slice(c.to);

  it.each([
    ["<title>타이머</title><p>x</p>", "<title>수업 타이머</title><p>x</p>"],
    ["abc", "abc"],
    ["", "새 글"],
    ["지울 글", ""],
    ["aaaa", "aa"],
    ["aa", "aaaa"],
    ["시작 가운데 끝", "시작 끝"],
  ])("%j → %j 를 정확히 만든다", (before, after) => {
    expect(apply(before, minimalTextChange(before, after))).toBe(after);
  });

  it("제목만 바뀌면 제목 안쪽만 바꾼다(뒤쪽 커서 위치가 따라 움직이도록)", () => {
    const c = minimalTextChange("<title>타이머</title><p>x</p>", "<title>수업 타이머</title><p>x</p>");
    expect(c).toEqual({ from: 7, to: 7, insert: "수업 " });
  });
});

describe("내용에 맞춤 높이(:auto)", () => {
  it("펜스 높이 표기를 저장값으로 읽는다", () => {
    expect(parseFenceHeight("auto")).toBe(CANVAS_HEIGHT_AUTO);
    expect(parseFenceHeight("300")).toBe(300);
    expect(parseFenceHeight(undefined)).toBe(0);
    expect(parseFenceLanguage("language-html-app:auto")).toEqual({
      kind: "html-app",
      height: CANVAS_HEIGHT_AUTO,
    });
  });

  it("html-app:auto로 저장하고 다시 읽어도 그대로다", () => {
    const md = serializeCodeEmbed({ v: 1, html: "<p>a</p>", css: "", javascript: "" }, CANVAS_HEIGHT_AUTO);
    expect(md.startsWith("```html-app:auto\n")).toBe(true);
    expect(repairCanvasMarkdown(md)).toBe(md);
  });

  it("높이 보고 스크립트는 <head> 안에 들어가고 size 신호를 읽는다", () => {
    const out = injectCanvasSizeReporter("<!DOCTYPE html><html><head><title>t</title></head><body></body></html>");
    expect(out).toMatch(/<head><script>.*ResizeObserver.*<\/script><title>/);
    expect(parseCanvasFrameSignal({ type: "altsis-canvas-error", kind: "size", h: 420 })).toEqual({ kind: "size", h: 420 });
    expect(parseCanvasFrameSignal({ type: "altsis-canvas-error", kind: "size", h: -3 })).toBeNull();
    expect(parseCanvasReport({ type: "altsis-canvas-error", kind: "size", h: 420 })).toBeNull();
  });
});

describe("외부 통신 알림", () => {
  it("network 보고는 콘솔 줄(통신)로 읽는다", () => {
    expect(
      parseCanvasReport({
        type: "altsis-canvas-error",
        kind: "network",
        level: "network",
        message: "fetch GET https://example.com/a",
      })
    ).toEqual({ kind: "console", level: "network", text: "fetch GET https://example.com/a" });
  });

  it("보고 스크립트에 통신 감시가 들어 있다(막지는 않음)", () => {
    const out = injectCanvasErrorReporter("<html><head></head><body></body></html>");
    expect(out).toContain('kind:"network"');
    expect(out).toContain("PerformanceObserver");
    expect(out).not.toMatch(/Content-Security-Policy/i);
  });
});
