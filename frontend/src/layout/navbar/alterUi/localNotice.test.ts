import i18n from "i18n";
import { buildHistoryForSkill } from "./historyForSkill";
import { formApplyPlan } from "./formApply";
import { planFormFileAttach } from "./formFileAttach";
import { formSaveErrorNotice, formSaveErrorText } from "./formSaveError";
import { notice, noticeBubble, noticeHistory, noticeScreen, shownContent, shownConversationTitle, type TLocalNotice } from "./localNotice";

/**
 * 종류마다 대표 값과, 화면·기록을 나누기 전에 AlterPanel이 말풍선에 넣던 한국어 문장.
 * 이 문장은 Alter(모델)에 가는 대화 기록이므로 글자 하나 달라지면 안 된다.
 */
const CASES: Array<[TLocalNotice, string]> = [
  [notice("generated"), "응답을 생성했습니다."],
  [notice("text", { text: "서버가 준 글 <b>&" }), "서버가 준 글 <b>&"],
  [notice("moving", { board: "2학년 과학", dest: "activity" }), "「2학년 과학」 새 활동 화면으로 이동해 초안을 채울게요."],
  [notice("moving", { board: "", dest: "document" }), "「보드」 새 글 화면으로 이동해 초안을 채울게요."],
  [
    notice("moveFailed", { board: "학급 보드", dest: "activity" }),
    "「학급 보드」에서 새 활동 화면을 열지 못해 초안을 채우지 못했어요. 이 보드에서 만들 권한이 있는지 확인한 뒤, 새 활동 화면을 열고 초안의 「반영」을 눌러 주세요.",
  ],
  [
    notice("moveFailed", { board: "", dest: "document" }),
    "「보드」에서 새 글 화면을 열지 못해 초안을 채우지 못했어요. 이 보드에서 만들 권한이 있는지 확인한 뒤, 새 글 화면을 열고 초안의 「반영」을 눌러 주세요.",
  ],
  [notice("deckNotPut"), "발표에 넣지 못했습니다. 발표가 다 열린 뒤 「발표에 넣기」를 눌러 주세요."],
  [notice("deckNotEdited"), "발표를 고치지 못했습니다. 발표를 새로 열었으면 다시 부탁해 주세요."],
  [notice("sheetNotPut"), "시트에 넣지 못했습니다. 시트가 다 열린 뒤 「시트에 넣기」를 눌러 주세요."],
  [notice("siteNotPut"), "홈페이지에 넣지 못했습니다. 코드나 실행 화면을 닫고 「홈페이지에 넣기」를 눌러 주세요."],
  [notice("staleApp"), "Altsis가 새로 바뀌어 넣지 못했습니다. 쓰던 것을 저장하고 새로고침한 뒤 다시 넣어 주세요."],
  [notice("saveFirst", { what: "발표" }), "이 새 글의 발표를 아직 저장하지 않았습니다. 저장한 뒤 다시 눌러 주세요."],
  [notice("saveFirst", { what: "표" }), "이 새 글의 표를 아직 저장하지 않았습니다. 저장한 뒤 다시 눌러 주세요."],
  [notice("noPlaceHere"), "지금 화면에는 이 초안을 넣을 곳이 없어 반영하지 않았습니다. 초안을 만든 화면을 연 뒤 다시 눌러 주세요."],
  [notice("appliedSyllabus", { n: 1 }), "초안 1개 항목을 학습 계획서에 반영했습니다. 내용을 확인·수정한 뒤 저장해 주세요."],
  [notice("appliedSyllabus", { n: 4 }), "초안 4개 항목을 학습 계획서에 반영했습니다. 내용을 확인·수정한 뒤 저장해 주세요."],
  [notice("appliedArchive", { n: 1 }), "초안 1칸을 기록에 반영했습니다. 확인 후 「변경 사항 저장」을 눌러 주세요."],
  [notice("appliedArchive", { n: 12 }), "초안 12칸을 기록에 반영했습니다. 확인 후 「변경 사항 저장」을 눌러 주세요."],
  [notice("appliedDocument"), "문서 초안을 에디터에 반영했습니다. 내용을 확인·수정한 뒤 저장해 주세요."],
  [notice("appliedActivity"), "활동 양식 초안을 에디터에 반영했습니다. 양식·설정을 확인·수정한 뒤 저장해 주세요."],
  [notice("appliedFormRefine"), "요청한 부분만 에디터에 반영했습니다. 확인한 뒤 저장해 주세요."],
  [notice("appliedForm"), "양식 초안을 에디터에 반영했습니다. 확인·수정한 뒤 저장해 주세요."],
  [
    notice("multiFileFields", { labels: ["첨부 1", "", "영수증 & <사진>"] }),
    "파일 칸이 여럿이라(「첨부 1」, 「파일」, 「영수증 & <사진>」) 첨부를 넣지 않았습니다. 알맞은 칸에 직접 올려 주세요.",
  ],
  [notice("attachFailedReason", { name: "영수증.jpg", reason: "파일이 너무 큽니다." }), "「영수증.jpg」 첨부를 넣지 못했습니다: 파일이 너무 큽니다."],
  [notice("attachFailedRetry", { name: "영수증.jpg" }), "「영수증.jpg」 첨부를 넣지 못했습니다: 다시 올려 주세요."],
  [notice("attachFailed", { name: "영수증.jpg" }), "「영수증.jpg」 첨부를 넣지 못했습니다. 파일 칸에 직접 올려 주세요."],
  [notice("attachPut", { n: 1, field: "증빙" }), "첨부 1개를 「증빙」 칸에 넣었습니다."],
  [notice("attachPut", { n: 3, field: "증빙" }), "첨부 3개를 「증빙」 칸에 넣었습니다."],
  [
    notice("adminFormNotHere"),
    "이 초안은 관리자 양식 초안이라 지금 연 활동에는 넣지 않았습니다. 같은 요청을 다시 보내면 이 활동의 초안으로 만듭니다.",
  ],
  [notice("needConfirm"), "확인 없이 양식에 반영할 수 없습니다."],
  [notice("openFormFirst"), "양식 문서를 연 뒤 초안을 반영할 수 있습니다."],
  [
    notice("formDuplicate", { title: "생활기록부" }),
    '같은 제목의 양식 「생활기록부」가 이미 있어 저장하지 않았습니다. 초안 제목을 바꿔 달라고 하거나(예: "제목을 ○○로 바꿔 줘"), 관리자 양식 목록에서 있는 양식을 열어 고쳐 주세요.',
  ],
  [
    notice("formDuplicate", { title: "시간표 양식" }),
    '같은 제목의 양식 「시간표 양식」이 이미 있어 저장하지 않았습니다. 초안 제목을 바꿔 달라고 하거나(예: "제목을 ○○로 바꿔 줘"), 관리자 양식 목록에서 있는 양식을 열어 고쳐 주세요.',
  ],
  [notice("formNoPermission"), "양식을 만들 권한이 없어 저장하지 않았습니다. 관리자 양식은 학교 관리자만 만들 수 있습니다."],
  [notice("formSaveFailed"), "양식을 저장하지 못했습니다. 잠시 뒤 다시 눌러 주세요."],
  [
    notice("savedNewForm", { title: "시간표 양식" }),
    "새 양식 「시간표 양식」으로 저장했습니다. 지금 열린 양식은 그대로입니다. 양식 목록에서 새 양식을 열 수 있습니다.",
  ],
  [
    notice("savedNewForm", { title: "생활기록부" }),
    "새 양식 「생활기록부」로 저장했습니다. 지금 열린 양식은 그대로입니다. 양식 목록에서 새 양식을 열 수 있습니다.",
  ],
  [notice("savedForm", { title: "시간표 양식" }), "양식 「시간표 양식」을 저장했습니다."],
  [notice("savedForm", { title: "생활기록부" }), "양식 「생활기록부」를 저장했습니다."],
  [notice("gradeSaved"), "채점 초안을 저장했습니다. 학생에게는 보이지 않습니다. 확인 후 「평가 확정」을 눌러 주세요."],
  [notice("gradeSavedMany", { n: 5, skipped: 0 }), "5명 채점 초안을 저장했습니다. 학생에게는 보이지 않습니다. 확인 후 「평가 확정」을 눌러 주세요."],
  [
    notice("gradeSavedMany", { n: 5, skipped: 2 }),
    "5명 채점 초안을 저장했습니다 (2명은 건너뜀). 학생에게는 보이지 않습니다. 확인 후 「평가 확정」을 눌러 주세요.",
  ],
  [notice("evalMoving", { title: "" }), "평가 화면을 열어 초안을 채웁니다. 채운 행을 확인한 뒤 행별 「저장」을 눌러 주세요."],
  [notice("evalMoving", { title: "2학년 과학" }), "「2학년 과학」 평가 화면을 열어 초안을 채웁니다. 채운 행을 확인한 뒤 행별 「저장」을 눌러 주세요."],
  [notice("evalApplied", { n: 1 }), "초안 1칸을 평가 표에 반영했습니다. 아직 저장되지 않았습니다. 확인 후 행별 「저장」을 눌러 주세요."],
  [notice("evalApplied", { n: 9 }), "초안 9칸을 평가 표에 반영했습니다. 아직 저장되지 않았습니다. 확인 후 행별 「저장」을 눌러 주세요."],
  [notice("evalSaved", { n: 9, saved: 3, failed: 0 }), "초안 9칸을 채우고 3명의 평가를 저장했습니다."],
  [
    notice("evalSavedPartial", { n: 9, saved: 2, failed: 1 }),
    "초안 9칸을 채우고 2명을 저장했습니다. 1명은 저장하지 못했습니다. 빨간 「저장」이 남은 행을 다시 눌러 주세요.",
  ],
];

afterEach(async () => {
  await i18n.changeLanguage("ko");
});

describe("로컬 안내 말풍선: 화면과 기록을 나눈다", () => {
  it("모든 종류를 대표 값으로 본다", () => {
    const seen = new Set(CASES.map(([item]) => item.kind));
    const all = ["generated", "text", "moving", "moveFailed", "noPlaceHere", "staleApp", "saveFirst", "deckNotPut", "deckNotEdited", "sheetNotPut", "siteNotPut", "appliedSyllabus", "appliedArchive", "appliedDocument", "appliedActivity", "appliedFormRefine", "appliedForm", "multiFileFields", "attachFailedReason", "attachFailedRetry", "attachFailed", "attachPut", "adminFormNotHere", "needConfirm", "openFormFirst", "formDuplicate", "formNoPermission", "formSaveFailed", "savedNewForm", "savedForm", "gradeSaved", "gradeSavedMany", "evalMoving", "evalApplied", "evalSaved", "evalSavedPartial"];
    expect([...seen].sort()).toEqual([...all].sort());
  });

  it.each(CASES)("기록 문장은 나누기 전의 한국어 글자 그대로다: %j", (item, before) => {
    expect(noticeHistory([item])).toBe(before);
    expect(noticeBubble(item).content).toBe(before);
  });

  it.each(CASES)("Alter에 가는 기록(buildHistoryForSkill)에 한국어 문장이 그대로 들어간다: %j", async (item, before) => {
    // 화면 언어가 영어여도 기록은 달라지지 않는다.
    await i18n.changeLanguage("en");
    const msgs = [
      { id: "u1", role: "user" as const, content: "초안 반영해 줘", skill: "agent" },
      { id: "a1", role: "assistant" as const, ...noticeBubble(item), skill: "agent" },
    ];
    expect(buildHistoryForSkill(msgs, "agent")).toEqual([
      { role: "user", content: "초안 반영해 줘" },
      { role: "assistant", content: before },
    ]);
    expect(buildHistoryForSkill(msgs, "chat")[1]).toEqual({ role: "assistant", content: before });
  });

  it.each(CASES)("한국어 화면 문장은 기록 문장과 같은 글자다: %j", (item, before) => {
    expect(noticeScreen([item])).toBe(before);
    expect(shownContent(noticeBubble(item))).toBe(before);
  });

  it("영어 화면에서는 영어로 그리고, 한글이 남지 않는다(사용자·서버 글은 빼고)", async () => {
    await i18n.changeLanguage("en");
    const plain = CASES.filter(([item]) => item.kind !== "text").map(([item]) =>
      noticeScreen([{ kind: item.kind, params: { ...item.params, board: "B", title: "T", name: "N", field: "F", reason: "R", labels: ["L", ""] } }])
    );
    plain.forEach((text) => expect(text).not.toMatch(/[가-힣「」]|\{\{/));
    expect(noticeScreen([notice("appliedArchive", { n: 1 })])).toBe("Applied 1 draft field to the records. Review it, then press “Save changes”.");
    expect(noticeScreen([notice("appliedArchive", { n: 3 })])).toBe("Applied 3 draft fields to the records. Review them, then press “Save changes”.");
    expect(noticeScreen([notice("moving", { board: "", dest: "activity" })])).toBe("Opening the New activity screen in “Board” to fill in the draft.");
  });

  it("여러 안내는 한 칸 띄워 잇는다(양식 첨부 소식)", () => {
    const list = [notice("attachPut", { n: 2, field: "증빙" }), notice("attachFailed", { name: "a.pdf" })];
    const text = "첨부 2개를 「증빙」 칸에 넣었습니다. 「a.pdf」 첨부를 넣지 못했습니다. 파일 칸에 직접 올려 주세요.";
    expect(noticeBubble(...list)).toEqual({ content: text, notice: list });
    expect(noticeScreen(list)).toBe(text);
  });

  it("옛 메시지·서버 답(notice 없음)은 저장된 글 그대로 보인다", async () => {
    await i18n.changeLanguage("en");
    expect(shownContent({ content: "초안 3칸을 기록에 반영했습니다." })).toBe("초안 3칸을 기록에 반영했습니다.");
    expect(shownContent({ content: "글", notice: [] })).toBe("글");
  });

  it("모르는 종류(나중 판의 값)는 빈 글로 두고 죽지 않는다", () => {
    expect(noticeScreen([{ kind: "nope" as never }])).toBe("");
    expect(noticeHistory([{ kind: "nope" as never }])).toBe("");
  });

  it("머리 제목: 상태 값 「새 대화」는 그대로, 그릴 때만 화면 언어", async () => {
    expect(shownConversationTitle("새 대화")).toBe("새 대화");
    expect(shownConversationTitle("")).toBe("새 대화");
    expect(shownConversationTitle("병원비 기안문")).toBe("병원비 기안문");
    await i18n.changeLanguage("en");
    expect(shownConversationTitle("새 대화")).toBe("New conversation");
    expect(shownConversationTitle("병원비 기안문")).toBe("병원비 기안문");
  });
});

describe("안내를 만드는 세 모듈: 글은 그대로, 종류를 함께 준다", () => {
  it("양식 저장 실패", () => {
    const dup = { response: { status: 409 } };
    expect(formSaveErrorNotice(dup, "생활기록부")).toEqual(notice("formDuplicate", { title: "생활기록부" }));
    expect(formSaveErrorText(dup, "생활기록부")).toBe(noticeHistory([formSaveErrorNotice(dup, "생활기록부")]));
    expect(formSaveErrorNotice({ response: { status: 403 } }, "t").kind).toBe("formNoPermission");
    expect(formSaveErrorNotice({ response: { status: 500, data: { message: "서버 글" } } }, "t")).toEqual(notice("text", { text: "서버 글" }));
    expect(formSaveErrorNotice({ response: { data: { message: "Request failed with status code 500" } } }, "t").kind).toBe("formSaveFailed");
  });

  it("양식 반영 거절", () => {
    const none = formApplyPlan({ title: "t" }, false);
    expect(none).toEqual({ ok: false, message: "확인 없이 양식에 반영할 수 없습니다.", notice: notice("needConfirm") });
    const closed = formApplyPlan({ confirmationId: "c", writeMode: "refine" }, false);
    expect(closed).toEqual({ ok: false, message: "양식 문서를 연 뒤 초안을 반영할 수 있습니다.", notice: notice("openFormFirst") });
  });

  it("파일 칸이 여럿", () => {
    const plan = planFormFileAttach({
      fields: [
        { fieldId: "a", label: "칸 1", type: "file" },
        { fieldId: "b", type: "file" },
      ],
      attachments: [{ kind: "image", name: "r.jpg", key: "k" }],
    });
    expect(plan).toEqual({
      attach: [],
      note: "파일 칸이 여럿이라(「칸 1」, 「파일」) 첨부를 넣지 않았습니다. 알맞은 칸에 직접 올려 주세요.",
      notice: notice("multiFileFields", { labels: ["칸 1", ""] }),
    });
  });
});
