import { cleanProbe, createTurnProbe, historyFacts, probeLine } from "../turnProbe.js";
import { toAuditRecord } from "../auditRetention.js";

const PAGE = "<!DOCTYPE html><html><body><h1>성경 읽기</h1><script>let read = {};</script></body></html>";
const webRow = (title, body = PAGE) => ({
  role: "assistant",
  content: `성경 읽기 앱을 만들었습니다.\n\n[작성한 웹 문서「${title}」. 실행하는 HTML 앱. 사용자 화면의 카드에 있는 버튼: 실행하기. 이 대괄호 줄은 화면 기록]\n${body}`,
});

describe("turnProbe", () => {
  test("받은 기록의 앞 문서 표시를 센다", () => {
    const facts = historyFacts([{ role: "user", content: "성경읽기앱 만들어줘" }, webRow("성경 읽기 앱")]);
    expect(facts).toMatchObject({ rows: 2, docMarks: 1, webMarks: 1 });
    expect(facts.lastMarkChars).toBeGreaterThan(PAGE.length);
    expect(historyFacts([{ role: "assistant", content: "그냥 답" }])).toMatchObject({ docMarks: 0, webMarks: 0, lastMarkChars: 0 });
  });

  test("고리 밖에서 도구 호출·돌려보냄·끊김·초안 출처를 모은다", async () => {
    const ctx = { pageContext: { priorWebApp: { title: "성경 읽기 앱", html: PAGE, version: 1 } } };
    const probe = createTurnProbe({ history: [webRow("성경 읽기 앱")], ctx });
    const seen = [];
    const generate = probe.wrap(async () => ({ text: "", finish: "length", toolCalls: [{ name: "write_document", arguments: { title: "📖 성경 읽기 앱", content: "# 66권 체크표\n- 창세기" } }] }));
    await generate({});
    const onEvent = probe.listen((type, data) => seen.push([type, data.name]));
    onEvent("tool", { name: "write_document", status: "done", code: "바로 앞에 만든 웹 문서가 있는데" });
    onEvent("step", { message: "생각 중" });
    probe.loopDone({ draft: null });
    const out = probe.result({ draft: { kind: "document", docType: "general", title: "x", content: "# 66권" } });
    expect(seen).toEqual([["tool", "write_document"], ["step", undefined]]);
    expect(out.prior).toEqual({ found: false });
    expect(out.app).toEqual({ found: true, version: 1, chars: PAGE.length });
    expect(out.calls[0]).toMatchObject({ name: "write_document", page: false, sameTitle: false });
    expect(out.tools).toEqual([{ name: "write_document", status: "done", code: "redo" }]);
    expect(out.finishes).toEqual(["length"]);
    expect(out.from).toBe("post");
    expect(out.draft).toMatchObject({ kind: "document", docType: "general", version: 1 });
  });

  test("답을 되돌린 점검의 이름과 도구만 남기고 글은 남기지 않는다", async () => {
    const probe = createTurnProbe({ history: [] });
    const generate = probe.wrap(async () => ({ text: "답" }));
    await generate({ messages: [{ role: "user", content: "질문" }] });
    await generate({ messages: [{ role: "user", content: '<alter_check name="_read">\n먼저 확인하세요: search_product_guide(「김하늘」 안내).\n</alter_check>' }] });
    const out = probe.result({});
    expect(out.checks).toEqual(["_read:search_product_guide"]);
    expect(probeLine(out)).toContain("점검 _read:search_product_guide");
    expect(cleanProbe({}).checks).toBeUndefined();
  });

  test("고리가 만든 초안을 그대로 두면 loop", () => {
    const probe = createTurnProbe({ history: [] });
    const draft = { kind: "document", docType: "web", version: 2, content: PAGE };
    probe.loopDone({ draft });
    expect(probe.result({ draft }).from).toBe("loop");
    expect(probe.result({ draft: null }).from).toBe("none");
  });

  test("요약 한 줄과 감사 기록에 제목·본문 글이 들어가지 않는다", () => {
    const probe = createTurnProbe({ history: [webRow("비밀 제목")], ctx: { pageContext: { priorWebApp: { title: "비밀 제목", html: PAGE, version: 1 } } } });
    probe.loopDone({ draft: { kind: "document", docType: "web", version: 2, title: "비밀 제목", content: PAGE } });
    const out = probe.result({ draft: { kind: "document", docType: "web", version: 2, title: "비밀 제목", content: PAGE } });
    const line = probeLine(out);
    expect(line).toContain("앱 1판");
    expect(line).toContain("초안 web 2판(loop)");
    expect(line).not.toContain("비밀");
    const row = toAuditRecord({ academyId: "a", decision: "trace", probe: { ...out, extra: "비밀 제목" } });
    expect(row.probe.draft).toEqual({ kind: "document", docType: "web", version: 2, chars: PAGE.length });
    expect(JSON.stringify(row.probe)).not.toContain("비밀");
    expect(cleanProbe("x")).toBeNull();
  });
});
