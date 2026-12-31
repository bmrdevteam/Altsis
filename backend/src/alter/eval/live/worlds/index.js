/**
 * 측정용 가상 활동(2026-12-26): 양식에 채워 내는 일은 활동·결재 후보·작성 규칙이 있어야 잴 수 있는데, 시험 서버는 운영과 같은
 * DB를 써서 측정하려고 활동을 만들어 두지 않는다. 문제의 world가 정한 자료를 도구의 ctx.deps로 넣는다.
 * 서버 안에서만 넘기고(inProcessTurn → req._alterEvalDeps) 화면에서는 넣을 수 없다. 카드를 누르지 않으니 저장도 없다.
 */
import { calendarPage, todosPage } from "./calendarPage.js";
import { directMessages } from "./directMessages.js";
import { grading, gradingAway, gradingChat } from "./grading.js";
import { recordItems, records } from "./records.js";
import { materials } from "./materials.js";
import { PEOPLE, proposalForm } from "./proposalForm.js";
import { REQUEST_FORMS } from "./requestForms.js";
import { workday } from "./workday.js";

const WRITING_RULES = {
  title: "공문서 작성법",
  text: `제목은 핵심 단어로 쓰고, 물품이 여럿이면 「외 3종」처럼 줄인다. 예: 과학 실험 재료(비커 외 2종) 구입
1번은 「관련:」으로 시작해 근거를 적는다. 근거가 없으면 교육과정운영계획을 적는다.
날짜는 2027. 3. 5.(금), 시각은 24시간제 14:30~16:00으로 쓴다.
항목은 1. → 가. → 1) 순서로 쓰고 문장은 「~하고자 합니다.」로 맺는다.
구입 기안은 품명·규격·단가·개수·금액·구입처·합계를 표로 적고, 그 아래에 예산 항목을 적는다. 총액은 금1,234,500원(금일백이십삼만사천오백원)으로 적는다.
물건을 사는 기안은 「행정(회람)」 묶음을 회람으로 지정한다.
붙임이 있으면 본문 아래 「붙임  견적서 1부.」로 적고, 글 끝에 두 칸 띄우고 「끝.」을 쓴다.
밖으로 보내는 공문은 첫 줄에 「귀 기관의 무궁한 발전을 기원합니다.」를 쓰고 경유에 담당자를 적는다.
학생 이름과 연락처를 본문에 드러내지 않는다.`,
};

/** away: 그 활동을 열지 않은 화면(달력)에서 부탁한다. 학교에는 다른 활동도 있어 낼 양식을 찾아야 한다. */
const proposal = ({ away = false } = {}) => {
  const base = proposalForm();
  const form = { ...base, approvalGroups: [...base.approvalGroups, { id: "g3", title: "행정(회람)", kind: "circulation", members: [{ user: PEOPLE.office }, { user: PEOPLE.other }] }] };
  const board = { _id: form.board, name: "결재 보드", isActive: true };
  const people = Object.values(PEOPLE).filter((one) => one !== PEOPLE.me);
  const survey = { _id: "a".repeat(24), board: form.board, title: "과학 실험 재료 만족도 조사", kind: "form", isActive: true, fields: [], settings: {} };
  const forms = away ? [survey, form] : [form];
  return {
    context: away ? { pageType: "calendar" } : { pageType: "activity", boardId: form.board, formId: form._id, boardName: board.name, label: form.title },
    deps: {
      respondFormById: async (id) => forms.find((one) => one._id === String(id)) || null,
      respondSchoolForms: async () => forms,
      loadAccessibleAltBoardFormsContext: async () => ({ boards: [{ ...board, creator: "none" }], forms, schoolRole: "teacher" }),
      boardActivityPairs: async () => ({ visible: forms.map((one) => ({ form: one, board })) }),
      respondBoard: async () => board,
      respondRole: async () => "teacher",
      respondMyRows: async () => [],
      respondLastRow: async () => null,
      respondCandidates: async () => ({ approval: people, circulation: people }),
      writingRules: async () => WRITING_RULES,
    },
  };
};

/** 칸이 여럿인 신청서 다섯이 있는 보드. 어느 양식인지는 말로만 안다. */
const requests = () => {
  const board = { _id: REQUEST_FORMS[0].board, name: "교무 신청 보드", isActive: true };
  const people = Object.values(PEOPLE).filter((one) => one !== PEOPLE.me);
  return {
    context: { pageType: "calendar" },
    deps: {
      respondFormById: async (id) => REQUEST_FORMS.find((one) => one._id === String(id)) || null,
      respondSchoolForms: async () => REQUEST_FORMS,
      loadAccessibleAltBoardFormsContext: async () => ({ boards: [{ ...board, creator: "none" }], forms: REQUEST_FORMS, schoolRole: "teacher" }),
      boardActivityPairs: async () => ({ visible: REQUEST_FORMS.map((one) => ({ form: one, board })) }),
      respondBoard: async () => board,
      respondRole: async () => "teacher",
      respondMyRows: async () => [],
      respondLastRow: async () => null,
      respondCandidates: async () => ({ approval: people, circulation: people }),
      writingRules: async () => WRITING_RULES,
    },
  };
};

/** 활동을 만들 보드가 하나 있는 화면. 활동 만들기 카드와 그 카드를 말로 고치기를 잰다(#2862, #2863). */
const makeBoard = () => {
  const board = { _id: "b".repeat(24), name: "2학년 수학 나눔터", isActive: true };
  return {
    context: { pageType: "calendar" },
    deps: { loadActivityTargets: async () => [board], findEditableActivities: async () => [] },
  };
};

/** 맡은 수업이 하나도 없는 학교 관리자. 측정 계정은 맡은 수업이 셋이라 이 관리자가 세특을 거절당하는 것을 재지 못했다(#708). */
const bareManager = () => ({ context: { pageType: "calendar" }, deps: { evaluationMentor: "0".repeat(24) } });

const WORLDS = { bareManager, calendarPage, directMessages, grading, gradingAway, gradingChat, makeBoard, materials, proposal, recordItems, records, requests, todosPage, proposalAway: () => proposal({ away: true }), workday };
export const worldOf = (name) => (Object.prototype.hasOwnProperty.call(WORLDS, String(name)) ? WORLDS[name]() : null);

/** 문제의 「{{day}}」를 가상 일정의 실제 날짜로 채운다. 채울 말이 없는 문제는 그대로. */
export const withWorldWords = (testCase) => {
  const words = testCase.world ? worldOf(testCase.world)?.words : null;
  if (!words) return testCase;
  const fill = (text) => String(text).replace(/\{\{(\w+)\}\}/g, (whole, name) => words[name] ?? whole);
  return { ...testCase, ...(testCase.message ? { message: fill(testCase.message) } : {}), ...(testCase.turns ? { turns: testCase.turns.map(fill) } : {}) };
};
