import makeWebApp from "../defs/makeWebApp.tool.js";
import editWebApp from "../defs/editWebApp.tool.js";
import { applyEdits, priorWebAppOf, webAppFromDraft, webAppTurnData } from "../../core/webApp.js";
import { finalizeToolResult } from "../finalize.js";
import { MAX_TOOL_RESULT_CHARS } from "../../core/limits.js";

// 2026-12-19 시험 서버 측정: "성경읽기앱 만들어줘" 세 번 중 두 번이 글 문서였다. 앱은 앱 도구가 만들고,
// 고칠 앱은 서버가 대화에서 읽으며(context.priorWebApp), 판은 서버가 올린다.
const APP = `<!doctype html>
<html><head><title>매일 성경</title></head>
<body><h1>매일 성경</h1><nav><button>홈</button></nav>
<script>const store = localStorage.getItem("bible");</script>
</body></html>`;
const withApp = (version = 1, facts = {}) => ({ turnFacts: facts, pageContext: { priorWebApp: { title: "성경 읽기 앱", html: APP, version } } });

describe("core/webApp", () => {
  test("저장된 웹 문서 초안만 앱으로 읽는다", () => {
    expect(webAppFromDraft({ kind: "document", docType: "web", title: "성경 읽기 앱", content: APP, version: 2 })).toEqual({ title: "성경 읽기 앱", html: APP, version: 2 });
    expect(webAppFromDraft({ kind: "document", docType: "general", title: "x", content: "# x" })).toBeNull();
    expect(priorWebAppOf(withApp())).toMatchObject({ title: "성경 읽기 앱", version: 1 });
    expect(priorWebAppOf({ pageContext: {} })).toBeNull();
  });

  test("찾아 바꾸기는 한 곳만 가리킬 때만 적용한다", () => {
    const ok = applyEdits(APP, [{ find: "<button>홈</button>", replace: "<button>홈</button><button>체크표</button>" }]);
    expect(ok.problems).toEqual([]);
    expect(ok.html).toContain("<button>체크표</button>");
    const bad = applyEdits(APP, [{ find: "없는 글", replace: "x" }, { find: "매일 성경", replace: "y" }]);
    expect(bad.problems.map((p) => p.kind)).toEqual(["missing", "ambiguous"]);
  });

  test("줄을 통째로 빼면 빈 줄을 남기지 않는다(표가 둘로 끊기지 않게)", () => {
    const table = "| 항목 | 금액 |\n| --- | --- |\n| 책 | 10원 |\n| 끈 | 20원 |\n| 합계 | 30원 |";
    expect(applyEdits(table, [{ find: "| 책 | 10원 |", replace: "" }, { find: "30원", replace: "20원" }]).html).toBe("| 항목 | 금액 |\n| --- | --- |\n| 끈 | 20원 |\n| 합계 | 20원 |");
    expect(applyEdits(table, [{ find: "| 책  |  10원 |", replace: "" }]).html).not.toContain("\n\n");
    // 줄의 한 부분만 빼면 줄은 그대로 있다.
    expect(applyEdits("가 나\n다", [{ find: " 나", replace: "" }]).html).toBe("가\n다");
  });

  test("턴 자료에 앱과 지금 HTML을 싣는다", () => {
    const text = webAppTurnData(priorWebAppOf(withApp(2)));
    expect(text).toContain("「성경 읽기 앱」 2판");
    expect(text).toContain("edit_web_app");
    expect(text).toContain("<button>홈</button>");
    expect(webAppTurnData(null)).toBe("");
  });
});

describe("make_web_app", () => {
  test("HTML 페이지면 웹 앱 1판, 글이면 한 번 돌려보낸다", async () => {
    const made = await makeWebApp.handler({ turnFacts: {} }, { title: "성경 읽기 앱", html: APP });
    expect(made.draft).toMatchObject({ kind: "document", docType: "web", title: "성경 읽기 앱", writeMode: "create" });
    expect(made.draft.version).toBeUndefined();
    const notPage = await makeWebApp.handler({ turnFacts: {} }, { title: "성경 읽기 앱", html: "# 성경 읽기\n- 창세기" });
    expect(notPage.redo).toBe(true);
  });

  test("홈페이지를 부탁한 말이면 홈페이지 스킬로 한 번 돌려보내고, 같은 인자로 다시 오면 만든다", async () => {
    const ctx = { turnFacts: {}, skillGate: {}, userMessage: "과학 축제 홈페이지 만들어 줘" };
    const first = await makeWebApp.handler(ctx, { title: "축제", html: APP });
    expect(first).toMatchObject({ redo: true, redoWith: "use_skill" });
    expect(first.draft).toBeUndefined();
    expect((await makeWebApp.handler(ctx, { title: "축제", html: APP })).draft).toBeTruthy();
  });

  test("이 대화에 앱이 있으면 고치기인지 한 번 묻고, 같은 인자로 다시 오면 새 앱으로 만든다", async () => {
    const ctx = withApp();
    const first = await makeWebApp.handler(ctx, { title: "새 앱", html: APP });
    expect(first.redo).toBe(true);
    expect(first.summary).toContain("edit_web_app");
    const again = await makeWebApp.handler(ctx, { title: "새 앱", html: APP });
    expect(again.draft).toMatchObject({ docType: "web", title: "새 앱" });
  });

  test("막힌 창에서 실패하는 바깥 통신은 한 번 돌려보낸다", async () => {
    const out = await makeWebApp.handler({ turnFacts: {} }, { title: "앱", html: APP.replace("const store", "fetch('https://x.example/api'); const store") });
    expect(out.redo).toBe(true);
    expect(out.summary).toContain('data-alter-lib="app"');
  });

  test("Altsis 라이브러리 이름 태그는 받고, 목록에 없는 이름은 한 번 돌려보낸다", async () => {
    const withLibs = APP.replace("<title>", '<link data-alter-lib="app"><script data-alter-lib="katex"></script><title>');
    const ok = await makeWebApp.handler({ turnFacts: {} }, { title: "앱", html: withLibs });
    expect(ok.draft).toMatchObject({ docType: "web" });
    const facts = {};
    const out = await makeWebApp.handler({ turnFacts: facts }, { title: "앱", html: APP.replace("<title>", '<script data-alter-lib="jquery"></script><title>') });
    expect(out.redo).toBe(true);
    expect(out.summary).toContain("「jquery」");
    const again = await makeWebApp.handler({ turnFacts: facts }, { title: "앱", html: APP.replace("<title>", '<script data-alter-lib="jquery"></script><title>') });
    expect(again.draft).toBeTruthy();
  });

  test("흔한 CDN 주소는 다시 쓰게 하지 않고 Altsis 라이브러리 태그로 바꿔 받는다", async () => {
    const html = APP.replace("<title>", '<script src="https://cdn.jsdelivr.net/npm/chart.js"></script><title>');
    const out = await makeWebApp.handler({ turnFacts: {} }, { title: "앱", html });
    expect(out.redo).toBeUndefined();
    expect(out.draft.content).toContain('<script data-alter-lib="chart"></script>');
    expect(out.draft.content).not.toContain("cdn.jsdelivr.net");
    expect(out.summary).toContain("Altsis 라이브러리 태그");
  });
});

describe("edit_web_app", () => {
  test("바꿀 곳만 받아 같은 제목의 다음 판을 만든다(판은 서버가 올림)", async () => {
    const out = await editWebApp.handler(withApp(2), { edits: [{ find: "<button>홈</button>", replace: "<button>홈</button><button>체크표</button>" }] });
    expect(out.draft).toMatchObject({ kind: "document", docType: "web", title: "성경 읽기 앱", version: 3, writeMode: "refine" });
    expect(out.draft.content).toContain("<button>체크표</button>");
    expect(out.draft.content).toContain('localStorage.getItem("bible")');
    expect(out.summary).toContain("3판");
  });

  test("찾지 못한 곳이 있으면 아무것도 바꾸지 않고 돌려보낸다", async () => {
    const out = await editWebApp.handler(withApp(), { edits: [{ find: "<button>홈</button>", replace: "a" }, { find: "없는 줄", replace: "b" }] });
    expect(out.redo).toBe(true);
    expect(out.draft).toBeUndefined();
    expect(out.summary).toContain("2번째 묶음");
  });

  test("어긋난 묶음만 다시 넘기면 앞서 맞은 묶음까지 든 다음 판을 낸다", async () => {
    const ctx = withApp(2);
    await editWebApp.handler(ctx, { edits: [{ find: "<button>홈</button>", replace: "<button>처음</button>" }, { find: "없는 줄", replace: "b" }] });
    const out = await editWebApp.handler(ctx, { edits: [{ find: "<h1>매일 성경</h1>", replace: "<h1>날마다 성경</h1>" }] });
    expect(out.draft.version).toBe(3);
    expect(out.draft.content).toContain("<button>처음</button>");
    expect(out.draft.content).toContain("날마다 성경");
  });

  test("카드를 낸 뒤 같은 턴에 더 고치면 방금 고친 앱에 이어서 넣는다", async () => {
    const ctx = withApp(2);
    const first = { find: "<button>홈</button>", replace: "<button>처음</button>" };
    await editWebApp.handler(ctx, { edits: [first] });
    const out = await editWebApp.handler(ctx, { edits: [first, { find: "<button>처음</button>", replace: "<button>처음</button><button>끝</button>" }] });
    expect(out.draft.version).toBe(3);
    expect(out.draft.content).toContain("<button>처음</button><button>끝</button>");
  });

  test("고친 HTML 전체는 받지 않고(바꿀 곳만), 앱이 없으면 고칠 수 없다고 한다", async () => {
    const whole = await editWebApp.handler(withApp(), { html: APP.replace("홈", "처음") });
    expect(whole.redo).toBe(true);
    expect(whole.draft).toBeUndefined();
    const none = await editWebApp.handler({ turnFacts: {}, pageContext: {} }, { edits: [{ find: "a", replace: "b" }] });
    expect(none.error).toContain("고칠 웹 앱이 없습니다");
    expect((await editWebApp.handler(withApp(), {})).redo).toBe(true);
  });

  // 2026-12-19 끝 기준 측정: 2만 자가 넘는 앱 초안이 도구 결과 한도(MAX_TOOL_RESULT_CHARS)에 잘려 카드 없이 사라졌다.
  test("2만 자가 넘는 앱 초안도 도구 결과 한도에 잘리지 않는다", async () => {
    const big = APP.replace("</body>", `<script>const BOOKS = ${JSON.stringify(Array.from({ length: 4000 }, (_, i) => `책${i}`))};</script></body>`);
    expect(big.length).toBeGreaterThan(25000);
    const made = await makeWebApp.handler({ turnFacts: {} }, { title: "성경 읽기 앱", html: big });
    const out = finalizeToolResult(makeWebApp, made);
    expect(out.draft.content).toBe(big);
    expect(JSON.stringify({ ...out, draft: null }).length).toBeLessThan(MAX_TOOL_RESULT_CHARS);
  });

  test("이 대화에 앱이 있을 때만 실린다", () => {
    expect(editWebApp.include({ mode: "chat" })).toBe(false);
    expect(editWebApp.include({ mode: "chat", webAppOpen: true })).toBe(true);
    expect(makeWebApp.include({ mode: "chat" })).toBe(true);
  });
});
