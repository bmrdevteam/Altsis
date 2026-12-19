/**
 * 요청함 계약: 맡길 수 있는 일만, 학생 정보를 읽은 턴은 막고, 학생 이름·사람을 가리키는 숫자는 가리고,
 * 미리보기와 보내기가 같은 글인지 지문으로 본다.
 */
import { buildInboxRequest, fingerprintOf, inboxKindOf, maskForInbox, NUMBER_MASK, targetOf, workGuide } from "../contract.js";
import { handoffFromTurn, noteInboxCall } from "../turnHandoff.js";

describe("inbox contract", () => {
  test("only result tools can be handed off", () => {
    expect(inboxKindOf("write_document")).toBe("document");
    expect(inboxKindOf("create_activity")).toBe("activity");
    expect(inboxKindOf("get_my_todos")).toBe("");
    expect(buildInboxRequest({ toolName: "get_my_todos", request: "할 일" }).error).toBe("KIND");
  });

  test("a turn that read student data is not handed off", () => {
    const out = buildInboxRequest({ toolName: "write_document", request: "세특 써 줘", studentRead: true });
    expect(out.error).toBe("STUDENT_DATA");
  });

  test("student names and id-like numbers are masked in the brief and title", () => {
    const out = buildInboxRequest({
      toolName: "write_document",
      args: { title: "김민수 상담 안내" },
      request: "김민수 학부모님께 보낼 안내문. 연락처 010-1234-5678, 학번 20261234",
      studentNames: ["김민수"],
    });
    expect(out.error).toBeUndefined();
    expect(out.brief).not.toContain("김민수");
    expect(out.title).not.toContain("김민수");
    expect(out.brief).not.toContain("010-1234-5678");
    expect(out.brief).not.toContain("20261234");
    expect(out.brief).toContain(NUMBER_MASK);
    expect(out.masked).toBeGreaterThanOrEqual(3);
  });

  test("an empty request is refused", () => {
    expect(buildInboxRequest({ toolName: "write_document", request: "   " }).error).toBe("EMPTY");
  });

  test("the activity target is set by code and the fingerprint follows the text", () => {
    expect(targetOf("activity", { board: "  3학년 과학  " })).toEqual({ board: "3학년 과학" });
    expect(targetOf("document", { board: "x" })).toEqual({});
    const a = buildInboxRequest({ toolName: "create_activity", args: { title: "퀴즈", board: "과학" }, request: "광합성 퀴즈" });
    const b = buildInboxRequest({ toolName: "create_activity", args: { title: "퀴즈", board: "과학" }, request: "광합성 퀴즈" });
    expect(a.fingerprint).toBe(b.fingerprint);
    expect(fingerprintOf({ ...a, brief: "다른 글" })).not.toBe(a.fingerprint);
  });

  test("masking keeps ordinary words", () => {
    expect(maskForInbox("이슬비가 온다", ["이슬"]).text).toBe("이슬비가 온다");
  });

  test("the guide says the result is only a draft", () => {
    expect(workGuide("document")).toContain("확인을 눌러야 저장");
    expect(workGuide("activity")).toContain("보드와 공개 여부는 Altsis가 정합니다");
  });
});

describe("turn handoff", () => {
  test("records the last successful result tool call with the task request", () => {
    const ctx = { turnFacts: {}, taskRequest: "가정통신문 써 줘", userMessage: "네" };
    noteInboxCall({ name: "get_my_todos" }, ctx, {}, { summary: "ok" });
    expect(ctx.turnFacts.inboxCall).toBeUndefined();
    noteInboxCall({ name: "write_document" }, ctx, { title: "안내", content: "본문" }, { error: "x" });
    expect(ctx.turnFacts.inboxCall).toBeUndefined();
    noteInboxCall({ name: "write_document" }, ctx, { title: "안내", content: "본문" }, { summary: "ok" });
    expect(ctx.turnFacts.inboxCall).toEqual({ tool: "write_document", args: { title: "안내", board: "" }, request: "가정통신문 써 줘" });
  });

  test("needs a shown result and no student data", () => {
    const inboxCall = { tool: "write_document", args: { title: "안내" }, request: "안내문" };
    expect(handoffFromTurn({ inboxCall, draft: { kind: "document" } })).toMatchObject({ kind: "document", request: "안내문" });
    expect(handoffFromTurn({ inboxCall, draft: null })).toBeNull();
    expect(handoffFromTurn({ inboxCall, draft: { kind: "document" }, readStudentData: true })).toBeNull();
    const activity = { tool: "create_activity", args: { board: "과학" }, request: "퀴즈" };
    expect(handoffFromTurn({ inboxCall: activity, confirmation: { id: "c1" } })).toMatchObject({ kind: "activity" });
    expect(handoffFromTurn({ inboxCall: activity })).toBeNull();
  });

  test("a document draft made outside the result tool still gets the button, a web app does not", () => {
    const skillDoc = handoffFromTurn({ draft: { kind: "document", title: "가정통신문", docType: "notice" }, fallbackRequest: "체험학습 안내문 써 줘" });
    expect(skillDoc).toEqual({ tool: "write_document", kind: "document", args: { title: "가정통신문", board: "" }, request: "체험학습 안내문 써 줘" });
    expect(handoffFromTurn({ draft: { kind: "document", title: "게임", docType: "web" }, fallbackRequest: "게임 만들어 줘" })).toBeNull();
    expect(handoffFromTurn({ draft: { kind: "document", title: "안내" }, fallbackRequest: "", readStudentData: false })).toBeNull();
    expect(handoffFromTurn({ draft: { kind: "document", title: "안내" }, fallbackRequest: "써 줘", readStudentData: true })).toBeNull();
    expect(handoffFromTurn({ draft: { kind: "evaluation" }, fallbackRequest: "써 줘" })).toBeNull();
  });
});
