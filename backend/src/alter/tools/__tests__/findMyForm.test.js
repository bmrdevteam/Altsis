import findMyForm from "../defs/findMyForm.tool.js";
import { pickFilingForms, respondPath } from "../lib/formFinder.js";
import { NO_FORM, pickRespondForm } from "../lib/respondTarget.js";
import { filingFirst } from "../lib/filingGuard.js";
import { isFilingRequest } from "../../routing/rules/intent.js";
import writeDocument from "../defs/writeDocument.tool.js";
import askUser from "../defs/askUser.tool.js";

const board = { _id: "b1", name: "교무 결재", members: [], writers: [] };
const form = (id, title, extra = {}) => ({ _id: id, board: "b1", title, kind: "form", fields: [], ...extra });

describe("낼 양식 고르기(2026-12-11 측정: 현장체험학습 신청서에 양식을 찾지 않고 날짜부터 물음)", () => {
  const pairs = [
    { form: form("f1", "조퇴신청서"), board },
    { form: form("f2", "교외 현장체험학습 신청서"), board },
    { form: form("f3", "결석계"), board },
  ];

  test("신청서처럼 흔한 말보다 무엇을 내는지로 고른다", () => {
    expect(pickFilingForms(pairs, "현장체험학습 신청서 초안 써 줘").pairs.map((p) => p.form._id)).toEqual(["f2"]);
    expect(pickFilingForms(pairs, "오늘 조퇴 기안 올려줘").pairs.map((p) => p.form._id)).toEqual(["f1"]);
    expect(pickFilingForms(pairs, "결석계 써야 해").kind).toBe("one");
    // 「계획」만 겹친 학생 활동은 낼 양식이 아니다(2027-01-01)
    const homework = [{ form: { _id: "h1", title: "모둠 자료 조사 계획서" }, board: { name: "창의융합 프로젝트" } }];
    expect(pickFilingForms(homework, "시립도서관 영화 상영회 공모 신청서 써 줘. 운영 계획 3단계").kind).toBe("none");
    expect(pickFilingForms(pairs, "출장 보고서").kind).toBe("none");
  });

  test("겹낱말의 꼬리 조각만 맞는 양식은 고르지 않는다(2026-12-11 5차 측정)", () => {
    const only = [{ form: form("f7", "웹 프로그래밍 오리엔테이션 및 학습 계획 수립"), board }];
    expect(pickFilingForms(only, "현장체험학습 신청서 초안 써 줘").kind).toBe("none");
  });

  test("쓰는 화면 경로", () => {
    expect(respondPath("b1", "f2")).toBe("/boards/b1?form=f2&mode=respond#활동");
  });

  test("도구는 낼 수 있는 양식만, 쓰는 화면 바로가기와 함께 준다", async () => {
    const user = { _id: "u1", auth: "teacher" };
    const ctx = {
      academyId: "a",
      school: { _id: "s" },
      user,
      turnFacts: {},
      deps: {
        loadAccessibleAltBoardFormsContext: async () => ({
          boards: [board],
          forms: [
            form("f2", "교외 현장체험학습 신청서", { fields: [{ type: "approval" }], createdAt: "2026-12-22T04:03:12Z" }),
            form("f9", "현장체험학습 앱", { kind: "app" }),
          ],
          schoolRole: "teacher",
        }),
      },
    };
    // 보드를 만든 사람은 보드 역할이 있어 낼 수 있다(서버가 제출을 막는 판정 그대로).
    board.creator = "u1";
    const out = await findMyForm.handler(ctx, { query: "현장체험학습 신청서" });
    expect(ctx.turnFacts.formLookedUp).toBe(true);
    // 만든 시각도 준다: 「최신순」을 물으면 「시각 정보 없음」이었다(#1873 74R).
    expect(out.forms).toEqual([{ form: "교외 현장체험학습 신청서", board: "교무 결재", created: expect.stringContaining("13:03"), approval: true }]);
    expect(out.links).toEqual([
      { kind: "page", title: "교외 현장체험학습 신청서", path: "/boards/b1?form=f2&mode=respond#활동", continues: true },
    ]);
    expect(JSON.stringify(out)).not.toContain("앱");
    // 같은 턴에 다시 부르면 같은 결과를 그대로 준다(다시 불러오지 않는다).
    const again = await findMyForm.handler(ctx, { query: "현장체험학습 신청서" });
    expect(again.summary).toMatch(/^이번 턴에 이미 찾았습니다/);
    expect(again.links).toEqual(out.links);

    // 마감된 양식은 낼 수 없다고 알리고 바로가기를 주지 않는다.
    const closedCtx = {
      ...ctx,
      turnFacts: {},
      deps: {
        loadAccessibleAltBoardFormsContext: async () => ({
          boards: [board],
          forms: [form("f2", "교외 현장체험학습 신청서", { settings: { closeAt: "2000-01-01T00:00:00Z" } })],
          schoolRole: "teacher",
        }),
      },
    };
    const closed = await findMyForm.handler(closedCtx, { query: "현장체험학습 신청서" });
    expect(closed.forms[0].closed).toBe("양식이 마감되었습니다.");
    expect(closed.links).toEqual([]);
    expect(closed.summary).toContain("지금은 낼 수 없습니다");
    delete board.creator;
  });
});

describe("신청서 턴은 양식을 먼저 찾는다", () => {
  test("신청서·기안 요청을 알아본다", () => {
    expect(isFilingRequest("현장체험학습 신청서 초안 써 줘")).toBe(true);
    expect(isFilingRequest("결석계 내야 해")).toBe(true);
    expect(isFilingRequest("결석 내역 알려줘")).toBe(false);
  });

  test("양식을 찾기 전의 문서 쓰기와 되묻기는 한 번 돌려보낸다", async () => {
    const ctx = { userMessage: "현장체험학습 신청서 초안 써 줘", turnFacts: {} };
    const asked = await askUser.handler(ctx, { question: "날짜는?", options: [{ label: "a" }, { label: "b" }] });
    expect(asked.summary).toContain("find_my_form");
    const doc = await writeDocument.handler(ctx, { title: "신청서", content: "내용" });
    expect(doc.draft.kind).toBe("document");
  });

  test("양식을 찾은 뒤에는 돌려보내지 않는다", () => {
    expect(filingFirst({ userMessage: "조퇴 기안 써 줘", turnFacts: { formLookedUp: true } })).toBeNull();
    expect(filingFirst({ userMessage: "가정통신문 써 줘", turnFacts: {} })).toBeNull();
  });

  test("'신청'만 겹치는 양식은 맞는 양식이 아니다(3차 측정: 무관한 신청 양식 5개와 바로가기)", async () => {
    const mk = (id, title, name) => ({ form: { _id: id, title }, board: { name } });
    const others = [
      mk("a", "1쿼터 컴퓨터 신청 프로그램", "신청"),
      mk("b", "2026학년도 별드림관 저녁활동 신청", "별드림관"),
      mk("c", "1쿼터 강의실 신청 프로그램", "신청"),
    ];
    expect(pickFilingForms(others, "현장체험학습 신청서 초안 써 줘").kind).toBe("none");
    expect(pickFilingForms(others, "신청서 써 줘").kind).toBe("vague");
    expect(pickFilingForms(others, "강의실 신청하고 싶어").pairs.map((p) => p.form._id)).toEqual(["c"]);
  });
});

describe("맞는 양식이 없을 때 누구에게 하는 답인지 가린다(2026-12-11 하루 평가 2차 5번)", () => {
  const load = async () => ({ boards: [], forms: [], schoolRole: "teacher" });
  const base = { academyId: "a", school: { _id: "s" }, user: { _id: "u1", auth: "teacher" }, deps: { loadAccessibleAltBoardFormsContext: load } };

  test("학부모 답장을 묻는 턴에는 보드 이야기를 빼라고 한다", async () => {
    const out = await findMyForm.handler(
      { ...base, turnFacts: {}, userMessage: "홍길동05 학부모님이 체험학습 가도 되는지 물어보셨어. 어떻게 답하면 좋을까?" },
      { query: "체험학습 신청서" }
    );
    expect(out.answerGuide).toContain("양식·보드 이야기는 답과 답장 초안에 넣지 말고");
    expect(out.answerGuide).not.toContain("담당 선생님께");
  });

  test("교직원이 직접 내는 요청이면 문서로 바로 쓰게 하고 선생님께 부탁하라고 하지 않는다", async () => {
    const out = await findMyForm.handler({ ...base, turnFacts: {}, userMessage: "강사 초빙 계획 기안 써 줘" }, { query: "강사 초빙 기안" });
    expect(out.answerGuide).toContain("write_document로 바로 쓰세요");
    expect(out.answerGuide).not.toContain("담당 선생님께");
  });

  test("학생이 직접 내는 요청이면 두 길을 준다", async () => {
    const out = await findMyForm.handler(
      { ...base, user: { _id: "u1", auth: "student" }, turnFacts: {}, userMessage: "현장체험학습 신청서 초안 써 줘" },
      { query: "현장체험학습 신청서" }
    );
    expect(out.answerGuide).toContain("담당 선생님께 보드에 양식을 열어 달라고");
  });
});

describe("교사의 기안은 학생용 양식이나 보드 이름만 맞는 양식에 넣지 않는다(chain ch-02b·06b, teacher tc-draft-lecturer)", () => {
  const room = { _id: "b2", name: "2학년 1반", creator: "u1", members: [], writers: [] };
  const family = { ...form("t1", "교외 체험학습 신청", { fields: [{ type: "input", label: "보호자 확인" }, { type: "approval" }] }), board: "b2" };
  const find = (userMessage, forms = [family]) =>
    findMyForm.handler(
      {
        academyId: "a",
        school: { _id: "s" },
        user: { _id: "u1", auth: "teacher" },
        turnFacts: {},
        userMessage,
        deps: { loadAccessibleAltBoardFormsContext: async () => ({ boards: [room], forms, schoolRole: "teacher" }) },
      },
      { query: userMessage }
    );

  test("체험학습 실시 기안·특강 기안·행사 내부결재에는 맞는 양식이 없다고 한다", async () => {
    for (const said of ["초3 도자기 마을 현장체험학습 실시 기안 써 줘", "진로 특강 기안 써 줘. 2학년 62명, 시청각실", "저녁 숲길 달리기 내부결재 써 줘. 1~2학년 96명"]) {
      expect((await find(said)).forms).toEqual([]);
    }
  });

  test("학생 과제는 제목 낱말이 겹쳐도 기안을 낼 양식이 아니다", async () => {
    const task = { ...form("t3", "모둠 자료 조사 계획서"), board: "b2" };
    expect((await find("현장체험학습 실시 계획 내부결재 기안문 써 줘", [family, task])).forms).toEqual([]);
  });

  test("제목이 맞는 결재 양식과, 이름을 댄 신청 양식은 그대로 찾는다", async () => {
    const own = { ...form("t2", "외부 강사 특강 운영"), board: "b2", fields: [{ type: "approval" }] };
    expect((await find("진로 특강 기안 써 줘. 2학년 62명", [family, own])).forms.map((one) => one.form)).toEqual(["외부 강사 특강 운영"]);
    expect((await find("교외 체험학습 신청 양식 열어 줘")).forms).toHaveLength(1);
  });

  test("맞는 양식이 없다고 정한 기안은 다른 양식을 찾아가지 않고 문서로 쓰게 한다. 활동 이름을 말했으면 그대로 찾는다", async () => {
    const ctx = (userMessage) => ({ academyId: "a", school: { _id: "s" }, user: { _id: "u1" }, turnFacts: { noFilingForm: true }, userMessage, deps: { respondSchoolForms: async () => [] } });
    expect(await pickRespondForm(ctx("현장체험학습 실시 기안 써 줘"), "교외 체험학습 신청")).toEqual({ error: NO_FORM });
    expect((await pickRespondForm(ctx("교외 체험학습 신청에 기안 넣어 줘"), "교외 체험학습 신청")).error).not.toBe(NO_FORM);
  });
});
