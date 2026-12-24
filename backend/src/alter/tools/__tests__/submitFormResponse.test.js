import { expectCardSaid } from "./helpers/cardSaid.js";
import { Types } from "mongoose";
import submitFormResponse from "../defs/submitFormResponse.tool.js";
import { buildResponseData, cannotSubmitFor } from "../lib/responseAnswers.js";

const me = new Types.ObjectId();
const user = { _id: me, academyId: "acad", userId: "t1", userName: "관리자뮤즈", auth: "member" };
const board = { _id: "b".repeat(24), name: "보드 관리 검증", schoolId: "s1", creator: me, isActive: true };
const FORM_ID = "f".repeat(24);

const form = (extra = {}) => ({
  _id: FORM_ID,
  board: board._id,
  title: "[Muse 시험] 12월16일 08시 응답점검",
  isActive: true,
  isDraft: false,
  settings: {},
  fields: [{ _id: "q1", label: "좋아하는 색", type: "text", permission: "respondent", required: true }],
  ...extra,
});

const ctx = (theForm, extra = {}) => ({
  user,
  academyId: "acad",
  school: { _id: "school" },
  pageContext: { boardId: board._id, formId: FORM_ID, pageType: "activity" },
  ...extra,
  deps: {
    respondFormById: async (id) => (id === FORM_ID ? theForm : null),
    respondSchoolForms: async () => [{ _id: FORM_ID, title: theForm.title, board: board._id }],
    respondBoard: async () => board,
    respondRole: async () => "teacher",
    respondMyRows: async () => [],
    ...(extra.deps || {}),
  },
});

describe("활동에 내 응답 내기 (#1362)", () => {
  test("지금 연 활동의 단답 칸 하나에 낼 답을 카드에 보인다", async () => {
    const out = await submitFormResponse.propose(ctx(form()), { answers: [{ answer: "파랑0829" }] });
    expectCardSaid(out, "submit_form_response");
    expect(out.error).toBeUndefined();
    expect(out.summary).toContain("「보드 관리 검증」 보드의 활동 「[Muse 시험] 12월16일 08시 응답점검」");
    expect(out.summary).toContain("1. 좋아하는 색: 파랑0829");
    expect(out.input).toEqual({ activity: FORM_ID, answers: [{ answer: "파랑0829" }] });
  });

  test("비공개 활동이면 「비공개라 응답을 받지 않는다」는 까닭과 공개로 바꾸는 다음 일을 준다", async () => {
    const out = await submitFormResponse.propose(ctx(form({ isDraft: true, creator: me })), { answers: [{ answer: "파랑0829" }] });
    expect(out.error).toBe("INVALID_INPUT");
    expect(out.summary).toContain("비공개(게시 전)라 응답을 받지 않습니다");
    expect(out.summary).toContain("권한 문제가 아님");
    // 작성자에게는 그 활동 id를 넣은 공개 카드를 바로 내게 한다(이름으로 다시 찾다 놓치지 않게, #1362).
    expect(out.offer).toMatchObject({ tool: "change_setting", card: true });
    expect(out.offer.text).toContain(`target "${FORM_ID}"`);
    expect(out.offer.text).toContain('"activity.visibility"');
  });

  test("비공개 활동을 작성자가 아닌 사람이 내려 하면 카드 대신 누가 공개로 바꾸는지 알린다", async () => {
    const other = new Types.ObjectId();
    const out = await submitFormResponse.propose(ctx(form({ isDraft: true, creator: other, creatorName: "피클" })), { answers: [{ answer: "파랑" }] });
    expect(out.offer).toBeUndefined();
    expect(out.summary).toContain("활동 작성자(피클)만");
  });

  test("이름으로 찾은 활동도 같은 판정을 쓴다", async () => {
    const out = await submitFormResponse.propose(ctx(form(), { pageContext: {} }), {
      activity: "[Muse 시험] 12월16일 08시 응답점검",
      answers: [{ answer: "파랑" }],
    });
    expect(out.summary).toContain("좋아하는 색: 파랑");
  });

  test("이미 냈고 재제출을 받지 않으면 카드를 만들지 않는다", async () => {
    const out = await submitFormResponse.propose(ctx(form(), { deps: { respondMyRows: async () => [{ _id: "r1" }] } }), {
      answers: [{ answer: "파랑" }],
    });
    expect(out.summary).toContain("다시 내기(재제출)를 받지 않습니다");
  });

  test("파일 칸이 있는 활동은 내지 않고 응답 화면 바로가기를 준다", async () => {
    const withFile = form({
      fields: [
        { _id: "q1", label: "소감", type: "text", permission: "respondent" },
        { _id: "q2", label: "사진", type: "file", permission: "respondent" },
      ],
    });
    const out = await submitFormResponse.propose(ctx(withFile), { answers: [{ question: "1", answer: "좋음" }] });
    expect(out.read).toBe(true);
    expect(out.summary).toContain("파일 칸");
    expect(out.links[0].path).toContain(`form=${FORM_ID}&mode=respond`);
  });

  test("구성원이 아닌 활동은 이름도 알리지 않는다", async () => {
    const out = await submitFormResponse.propose(
      ctx(form(), {
        deps: {
          respondBoard: async () => ({ ...board, creator: new Types.ObjectId(), members: { users: [], groups: {} } }),
          respondRole: async () => "student",
        },
      }),
      { answers: [{ answer: "파랑" }] }
    );
    expect(out.summary).toBe("그 활동을 찾지 못했거나 내가 응답하는 사람이 아닌 활동입니다.");
  });
});

describe("응답 값 만들기", () => {
  const quiz = form({
    fields: [
      { _id: "intro", label: "안내", type: "content", permission: "respondent" },
      { _id: "a", label: "학년", type: "radio", permission: "respondent", options: ["1학년", "2학년"], required: true },
      { _id: "b", label: "관심 분야", type: "multiSelect", permission: "respondent", options: ["과학", "수학", "미술"] },
      { _id: "c", label: "참가 날짜", type: "date", permission: "respondent" },
      { _id: "d", label: "동의", type: "checkbox", permission: "respondent" },
      { _id: "e", label: "인원", type: "number", permission: "respondent", validation: { max: 5 } },
      { _id: "f", label: "교사 메모", type: "text", permission: "owner" },
    ],
  });

  test("화면이 저장하는 꼴로 바꾼다", () => {
    const out = buildResponseData(quiz, [
      { question: "학년", answer: "2 학년" },
      { question: "3", answer: "과학, 미술" },
      { question: "참가 날짜", answer: "2026-12-18" },
      { question: "동의", answer: "예" },
      { question: "인원", answer: "3" },
    ]);
    expect(out.data).toEqual({ a: "2학년", b: ["과학", "미술"], c: "2026-12-18", d: true, e: 3 });
  });

  test("보기에 없는 답, 범위 밖 수, 꼭 채울 칸이 빠진 것, 교사 칸은 되묻는다", () => {
    expect(buildResponseData(quiz, [{ question: "학년", answer: "3학년" }]).error).toContain("보기: 1학년 / 2학년");
    expect(buildResponseData(quiz, [{ question: "학년", answer: "1학년" }, { question: "인원", answer: "9" }]).error).toContain("5 이하");
    expect(buildResponseData(quiz, [{ question: "인원", answer: "2" }]).error).toContain("꼭 채울 칸의 답이 없습니다: 「학년」");
    expect(buildResponseData(quiz, [{ question: "7", answer: "x" }]).error).toContain("응답하는 사람이 채우는 칸이 아닙니다");
    expect(buildResponseData(quiz, [{ answer: "1학년" }]).error).toContain("question에 번호나 문항 글");
  });

  test("조건부로 보이는 칸·요일마다 내는 활동은 대신 내지 않는다", () => {
    const conditional = form({ fields: [{ _id: "q", label: "x", type: "text", permission: "respondent", displayCondition: { enabled: true } }] });
    expect(cannotSubmitFor(conditional)).toContain("보이는 칸이 바뀌는");
    expect(cannotSubmitFor(form(), { weekday: true })).toContain("요일마다");
    expect(cannotSubmitFor(form())).toBe("");
  });
});
