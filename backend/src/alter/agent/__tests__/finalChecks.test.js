import { FINAL_CHECKS, createFinalChecks, joinOffer } from "../finalChecks.js";

// 계획 6단계: 답 끝 되돌림은 이 목록 하나다. 예전 루프의 플래그 8개(재시도·빈 답·카드 제안·먼저 읽기·사실·
// 정답 위치·말 제안·멈춘 길 사실)가 6개로 줄었다. 새 되돌림은 있는 것을 줄이거나 이 수를 고쳐 리뷰를 받는다.
const FINAL_CHECK_LIMIT = 6;

const turn = (over = {}) => ({
  draft: null,
  confirmation: null,
  pendingRedo: null,
  pendingOffer: null,
  called: new Set(),
  unread: () => [],
  byName: new Map(),
  facts: { check: () => null },
  userMessage: "",
  ...over,
});

describe("답 끝 되돌림 목록", () => {
  it("목록 길이가 묶여 있다", () => {
    expect(FINAL_CHECKS.length).toBe(FINAL_CHECK_LIMIT);
    expect(new Set(FINAL_CHECKS.map((one) => one.id)).size).toBe(FINAL_CHECKS.length);
  });

  it("같은 되돌림은 한 턴에 한 번만 건다", () => {
    const checks = createFinalChecks();
    const state = turn({ pendingRedo: { name: "write_document", label: "문서" } });
    expect(checks.next("다 했어요.", state)?.id).toBe("redo");
    expect(checks.next("다 했어요.", state)).toBeNull();
  });

  it("앞의 되돌림이 먼저 걸린다", () => {
    const checks = createFinalChecks();
    const state = turn({ unread: () => [{ tool: "get_course_evaluations" }], pendingOffer: { text: "x", tool: "set_grading" } });
    expect(checks.next("없습니다.", state)?.id).toBe("read");
    expect(checks.next("없습니다.", state)?.id).toBe("offer");
  });

  it("초안·확인 카드가 나온 턴은 재시도·먼저 읽기·제안을 걸지 않는다", () => {
    const checks = createFinalChecks();
    const state = turn({
      confirmation: { id: "c1" },
      pendingRedo: { name: "a", label: "a" },
      unread: () => [{ tool: "b" }],
      pendingOffer: { text: "x", tool: "c" },
    });
    expect(checks.next("확인 카드를 띄웠어요.", state)).toBeNull();
  });

  it("앞서 문서를 냈어도 그 뒤에 돌려보낸 일은 되돌린다(tc-new-bundle)", () => {
    const redo = { name: "ask_user", label: "질문하기", next: "create_activity" };
    expect(createFinalChecks().next("신청 활동은 아직 만들지 못했습니다.", turn({ draft: { kind: "document" }, pendingRedo: { ...redo, besideDraft: true } }))?.id).toBe("redo");
    expect(createFinalChecks().next("문서를 만들었습니다.", turn({ draft: { kind: "document" }, pendingRedo: redo }))).toBeNull();
    expect(createFinalChecks().next("카드를 띄웠습니다.", turn({ confirmation: { id: "c" }, pendingRedo: { ...redo, besideDraft: true } }))).toBeNull();
  });

  it("써 달라는 글을 길게 써낸 답은 끝의 「확인할 수 없음」으로 되돌리지 않는다(of-english-mail)", () => {
    const byName = new Map([["search_school_data", { readOnly: true }], ["search_product_guide", { readOnly: true }]]);
    const mail = `Dear Ms. Carter,\n\n${"We would like to plan two online sessions with your class. ".repeat(6)}\n\n`;
    const next = (text, userMessage) => createFinalChecks().next(text, turn({ byName, userMessage }));
    const ask = "Ms. Carter에게 영어 메일 써 줘";
    expect(next(`${mail}상대 학교의 연락처는 확인할 수 없어 비워 두었습니다.`, ask)).toBeNull();
    expect(next(`${mail}메일을 바로 보내는 기능은 없습니다.`, ask)).toBeNull();
    // 글을 쓰지 않았거나, 첫 문장부터 못 한다고 했거나, 글을 부탁한 말이 아니면 전처럼 되돌린다.
    expect(next("상대 학교의 연락처는 확인할 수 없습니다.", ask)?.id).toBe("read");
    expect(next(`그 학교는 확인할 수 없습니다.\n\n${mail}`, ask)?.id).toBe("read");
    expect(next(`${mail}그 학교는 확인할 수 없습니다.`, "Ms. Carter가 누구야?")?.id).toBe("read");
    // 학교 자료를 찾아본 것처럼 말하면 글이 있어도 되돌린다(#1189).
    expect(next(`${mail}학교 자료에서 찾지 못했습니다.`, ask)?.id).toBe("read");
  });

  it("제안은 카드로 낼 수 있으면 도구를 부르게 하고, 아니면 한 문장을 잇게 한다", () => {
    const card = createFinalChecks().next("못 했어요.", turn({ pendingOffer: { text: "x", tool: "set_grading", card: true }, byName: new Map([["set_grading", {}]]) }));
    expect(card).toMatchObject({ id: "offer", tag: "_offer" });
    expect(card.base).toBeUndefined();
    expect(card.finalOnly).toBeUndefined();

    const said = createFinalChecks().next("못 했어요.", turn({ pendingOffer: { text: "x", tool: "set_grading" } }));
    expect(said).toMatchObject({ id: "offer", base: "못 했어요.", finalOnly: true });

    expect(createFinalChecks().next("평가 활동으로 바꿔 드릴까요?", turn({ pendingOffer: { text: "x", tool: "set_grading" } }))).toBeNull();
  });

  it("멈춘 길의 답은 사실만 보고, 이미 건 사실 되돌림은 다시 걸지 않는다", () => {
    const checks = createFinalChecks();
    const state = turn({ facts: { check: () => ({ missing: ["13/16"], wrong: [] }) }, pendingRedo: { name: "a", label: "a" } });
    expect(checks.closing("끝", state)).toMatchObject({ id: "facts", tag: "_facts", detail: ["13/16"] });
    expect(checks.closing("끝", state)).toBeNull();
    expect(checks.used.has("redo")).toBe(false);
  });

  it("제안 한 문장은 원래 답 뒤에 잇는다", () => {
    expect(joinOffer("활동이 없어요.", "평가 활동으로 바꿔 드릴까요?")).toBe("활동이 없어요.\n\n평가 활동으로 바꿔 드릴까요?");
  });

  it("쓰기 부탁에 실린 쓰기 도구를 부르지 않고 못 한다고 끝내면 한 번 되돌린다(#1194 46R)", () => {
    const ask = "새 양식 '46R 양식'을 만들어 줘. 질문은 2개야.";
    const refusal = "설문·신청서 형태의 새 양식을 만들려면 보드 화면에서 진행해 주셔야 하며, Alter가 직접 생성해 드릴 수 있는 기능은 지원되지 않습니다.";
    const byName = new Map([["create_activity", { readOnly: false }], ["read_activity", { readOnly: true }]]);
    const hit = createFinalChecks().next(refusal, turn({ userMessage: ask, byName, called: new Set(["read_activity"]) }));
    expect(hit?.id).toBe("read");
    expect(hit.payload.note).toContain("create_activity");
    expect(createFinalChecks().next(refusal, turn({ userMessage: ask, byName, called: new Set(["create_activity"]) }))).toBeNull();
    expect(createFinalChecks().next(refusal, turn({ userMessage: "이 양식은 뭐야?", byName }))).toBeNull();
    // 못 한다는 답이 아니면 이 되돌림(쓰기 도구를 안 쓰고 못 한다고 함)은 걸지 않는다. 카드가 없는데 카드를 준비했다는 말은
    // 카드 되돌림(core/unbackedLookup.js unbackedCard, 2026-12-19)이 따로 잡는다.
    const claimed = createFinalChecks().next("새 활동 카드를 준비했습니다.", turn({ userMessage: ask, byName }));
    expect(claimed?.payload.note).toContain("카드를 하나도 만들지 않았는데");
    expect(claimed?.payload.note).not.toContain("실린 쓰기 도구");
  });

  it("결과물을 만드는 도구(makes)가 실렸는데 만들 수 없다고 끝내면 한 번 되돌린다(2026-12-19 테트리스)", () => {
    const ask = "테트리스 게임을 웹 문서(HTML)로 만들어 줘";
    const refusal = "죄송하지만 테트리스 같은 게임은 만들 수 없습니다.";
    const byName = new Map([["write_document", { readOnly: true, makes: "웹 페이지(HTML)·간단한 게임·코드" }], ["read_activity", { readOnly: true }]]);
    const hit = createFinalChecks().next(refusal, turn({ userMessage: ask, byName }));
    expect(hit?.id).toBe("read");
    expect(hit.payload.note).toContain("write_document");
    expect(createFinalChecks().next(refusal, turn({ userMessage: ask, byName, called: new Set(["write_document"]) }))).toBeNull();
  });

  it("되돌림 말에 「위 답은 보이지 않은 초안」을 실어 앞 답 정정으로 시작하지 않게 한다(#2437)", () => {
    const hit = createFinalChecks().next("다 했어요.", turn({ pendingRedo: { name: "write_document", label: "문서" } }));
    expect(hit.payload.draft).toMatch(/보이지 않은 초안/);
    // 카드 뒤 수는 읽은 자료를 옮긴 문장이라 카드 되돌림을 걸지 않는다.
    expect(createFinalChecks().next("날짜와 상관없이 지금 대기 중인 확인 요청(확인 카드) 47건입니다.", turn({ read: new Set(["read_alter_audits"]) }))).toBeNull();
  });
});

describe("받은 글로 다 한 일은 카드 이야기 한 문장 때문에 잃지 않는다(2026-12-27 fix3253c tc-grade-essays)", () => {
  const byName = new Map([["grade_responses", { readOnly: true, makes: "채점 초안" }], ["get_current_screen", { readOnly: true }]]);
  const ask = "글 두 편 채점해 줘.\n[1] 동물원은 필요하다. 멸종 위기 동물을 지킨다.\n[2] 동물원은 없어져야 한다. 동물이 갇혀 있다.";
  const graded = `| 글 | 주장 | 근거 | 합계 | 순위 |\n|---|---|---|---|---|\n| 1 | 18 | 40 | 58 | 1위 |\n| 2 | 17 | 20 | 37 | 2위 |\n\n${"첫째 글은 주장 뒤에 멸종 위기 동물 보호라는 까닭을 들어 근거가 분명합니다. ".repeat(6)}`;

  it("되돌린 뒤 본문이 사라지면 무엇을 더 읽었든 처음 답을 쓴다", () => {
    const checks = createFinalChecks();
    const said = `${graded}\n\n점수를 담은 확인 카드를 띄웠습니다.`;
    expect(checks.next(said, turn({ userMessage: ask, byName })).id).toBe("read");
    const lost = "만들어 둔 확인 카드가 없습니다. 활동 이름을 알려 주세요.";
    expect(checks.settle(lost, turn({ userMessage: ask, byName, called: new Set(["get_current_screen"]) }))).toBe(said);
    expect(checks.settle(lost, turn({ userMessage: ask, byName, confirmation: { id: "c" } }))).toBe(lost);
  });

  it("자료를 받지 않고 만들었다고 한 답은 두지 않는다", () => {
    const checks = createFinalChecks();
    const said = `${"요청하신 앱을 만들었고 체크표와 진도 표시를 넣었습니다. ".repeat(12)}카드에서 확인해 보세요.`;
    checks.next(said, turn({ userMessage: "읽기 앱 만들어 줘", byName }));
    expect(checks.settle("아직 만들지 못했습니다.", turn({ userMessage: "읽기 앱 만들어 줘", byName }))).toBe("아직 만들지 못했습니다.");
  });

  it("조건 뒤에 나온 카드 제안은 되돌리지 않고, 되돌림에는 사용자의 말을 옮겨 적는다", () => {
    expect(createFinalChecks().next(`${graded}\n\n활동 이름을 알려 주시면 확인 카드로 저장해 드리겠습니다.`, turn({ userMessage: ask, byName }))).toBeNull();
    const hit = createFinalChecks().next("카드를 누르시면 저장됩니다.", turn({ userMessage: "전체를 줄이고\n표로 정리해 줘", byName }));
    expect(hit.payload.note).toContain("「전체를 줄이고 표로 정리해 줘」");
  });
});

test("표의 머리글만 쓰고 끝난 답은 한 번 돌려보낸다(#2847 54·58묶음)", () => {
  const empty = FINAL_CHECKS.find((one) => one.id === "empty");
  const head = "| 학생 | 5번 | 총점 |\n|---|---|---|";
  expect(empty.check(head, {})).toMatchObject({ tag: "_empty", finalOnly: true });
  expect(empty.check(`다시 계산했습니다.\n\n${head}\n`, {})).not.toBeNull();
  expect(empty.check(`${head}\n| 가람 | 36 | 96 |`, {})).toBeNull();
  expect(empty.check("위와 같습니다.\n\n---", {})).toBeNull();
  expect(empty.check(head, { draft: {} })).toBeNull();
});
