/**
 * 초안과 점검의 연락처: 바깥 AI에는 가려서 가고, 받은 글에 있던 것은 결과에 남고, 지어낸 것은 가린다.
 * 문서 초안은 documentContacts.test.js가 본다.
 */
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));
jest.mock("../../src/models/index.js", () => require("../helpers/fakeModels.js").mockModelsModule(["Syllabus", "Registration"]));
jest.mock("../../src/services/courseActivityEvidence.js", () => ({
  loadCourseActivityEvidence: async () => ({ byStudent: new Map(), activities: 0 }),
}));

import {
  executeActivityDraftSkill, executeArchiveDraftSkill, executeDocumentReviewSkill, executeEvaluationDraftSkill, executeFormResponseDraftSkill, executeSyllabusDraftSkill,
} from "../../src/services/aiSkills.js";
import { buildKindRequest, readKindAnswer } from "../../src/services/alterAiTaskKinds.js";
import { academy } from "../fixtures/approvalForm.js";
import { fakeModels } from "../helpers/fakeModels.js";
import { answerWith, restoreNetwork, sentText } from "../helpers/fakeNetwork.js";

const [PHONE, MAIL, MADE_UP] = ["010-1234-5678", "camp@school.kr", "010-7777-8888"];
const TEACHER = { _id: "t1", userId: "teacher01", auth: "member" };
const base = { academyId: "test", user: TEACHER, academy: academy(), season: null, school: null, message: "" };
const block = (value) => `<<<JSON>>>\n${JSON.stringify(value)}\n<<<END>>>`;
const hiddenOutside = () => expect(sentText()).not.toMatch(/1234-5678|camp@school|5555-6666/);

beforeEach(() => fakeModels.reset());
afterEach(restoreNetwork);

test("활동: 요청에 적은 번호와 메일은 안내와 문항에 남는다", async () => {
  answerWith(() =>
    block({ title: "캠프 신청", description: "문의 [연락처1]", fields: [{ label: "안내", type: "content", content: `담당 [이메일1], 보건실 ${MADE_UP}` }, { label: "참가 여부([연락처1]로 연락)", type: "text" }], settings: {}, rubrics: [] }),
  );
  const { draft } = await executeActivityDraftSkill({ ...base, message: `캠프 신청 활동을 만들어 줘. 문의 ${PHONE}, 메일 ${MAIL}`, context: { formType: "application" } });
  expect(draft.description).toBe(`문의 ${PHONE}`);
  expect(draft.fields[0].content).toBe(`담당 ${MAIL}, 보건실 [연락처]`);
  expect(draft.fields[1].label).toBe(`참가 여부(${PHONE}로 연락)`);
  hiddenOutside();
});

test("응답: 지금 응답을 다듬어도 번호가 남는다", async () => {
  answerWith(() => `<<<FIELD f1 type=textarea>>>\n비상 연락은 [연락처1], 병원은 ${MADE_UP}\n<<<END_FIELD>>>`);
  const { draft } = await executeFormResponseDraftSkill({
    ...base,
    message: "다듬어 줘",
    context: { writeMode: "refine", fields: [{ fieldId: "f1", type: "textarea", label: "비상 연락처", permission: "respondent" }], currentResponses: { f1: `비상시 ${PHONE}` } },
  });
  expect(draft.byField.f1).toBe(`비상 연락은 ${PHONE}, 병원은 [연락처]`);
  hiddenOutside();
});

test("점검: 문제된 원문과 고친 예시에 번호가 남아, 문서에서 그 줄을 찾을 수 있다", async () => {
  const line = `문의 : ${PHONE}`;
  answerWith(() => JSON.stringify({ summary: "띄어쓰기를 봐 주세요.", overallLevel: "fair", items: [{ field: "안내 · 문의", level: "needs_work", comment: "띄어쓰기", quote: "문의 : [연락처1]", exampleBefore: "문의 : [연락처1]", exampleAfter: `문의: [연락처1], ${MADE_UP}` }] }));
  const { review } = await executeDocumentReviewSkill({ ...base, context: { documentTitle: "안내", documentText: `캠프 안내\n${line}` } });
  expect(review.items[0]).toMatchObject({ level: "needs_work", quote: line, exampleBefore: line, exampleAfter: `문의: ${PHONE}, [연락처]` });
  hiddenOutside();
});

describe("평가와 기록", () => {
  const OTHER = "010-5555-6666";
  const notes = { s01: `보호자 상담(${PHONE})에서 발표 준비를 꼼꼼히 했다고 함`, s02: `보호자 상담(${OTHER})에서 실험을 좋아한다고 함` };
  // 두 학생 모두에게 첫째 학생의 번호를 쓴 답
  const lines = (label) => ["s01", "s02"].map((id) => `${id}|||${label}|||보호자와 [연락처1]로 상담하며 준비 과정을 함께 살핌.`).concat("END").join("\n");
  const [mine, others] = [`보호자와 ${PHONE}로 상담하며 준비 과정을 함께 살핌.`, "보호자와 [연락처]로 상담하며 준비 과정을 함께 살핌."];

  test("평가: 그 학생의 글에 있던 번호만 남고, 다른 학생의 번호는 가린다", async () => {
    fakeModels.put("Syllabus", { _id: "syl1", season: "season1", classTitle: "[시험] 과학탐구", teachers: [{ _id: "t1" }] });
    answerWith(() => lines("멘토평가"));
    const { draft } = await executeEvaluationDraftSkill({
      ...base,
      season: { _id: "season1", school: "school1" },
      registration: { permissionEvaluationV2: true },
      context: {
        syllabusId: "syl1",
        formEvaluation: [{ label: "자기평가", type: "input", authOption: "editByStudent" }, { label: "멘토평가", type: "input" }],
        targetLabels: ["멘토평가"],
        contextLabels: ["자기평가"],
        csv: ["ID,이름,자기평가,멘토평가", `s01,학생01,${notes.s01},`, `s02,학생02,${notes.s02},`].join("\n"),
      },
    });
    expect(draft.rows.map(({ values }) => values["멘토평가"])).toEqual([mine, others]);
    hiddenOutside();
  });

  const archive = (context) =>
    executeArchiveDraftSkill({
      ...base,
      season: { _id: "season1" },
      school: { _id: "school1", formArchive: [{ label: "상담 기록", authTeacher: "viewAndEditStudents", fields: [{ label: "관찰 메모", type: "input" }, { label: "상담 요약", type: "input" }] }] },
      registration: { role: "teacher" },
      context: {
        archiveLabel: "상담 기록",
        targetLabels: ["상담 요약"],
        rows: ["s01", "s02"].map((id) => ({ studentId: id, studentName: id, values: { "관찰 메모": notes[id], "상담 요약": "" } })),
        ...context,
      },
    });

  test("기록: 그 학생의 글에 있던 번호만 남고, 모두에게 넣을 문구에는 학생의 번호가 들지 않는다", async () => {
    answerWith(() => lines("상담 요약"));
    const each = await archive();
    expect(each.draft.rows.map(({ values }) => values["상담 요약"])).toEqual([mine, others]);
    hiddenOutside();
    answerWith(() => "상담 요약|||[연락처1]로 상담을 이어 감.\nEND");
    const shared = await archive({ writeMode: "sameText" });
    expect(shared.draft.rows.map(({ values }) => values["상담 요약"])).toEqual(Array(2).fill("[연락처]로 상담을 이어 감."));
  });

  test("기록: 붙인 파일에 있던 번호도 남는다", async () => {
    answerWith(() => "s01|||상담 요약|||담당 교사 [연락처1]에게 상담을 이어 감.\nEND");
    const context = { rows: [{ studentId: "s01", studentName: "s01", values: {} }], attachments: [{ kind: "text", name: "메모.txt", text: `담당 교사 ${PHONE}` }] };
    const { draft } = await archive(context);
    expect(draft.rows[0].values["상담 요약"]).toBe(`담당 교사 ${PHONE}에게 상담을 이어 감.`);
    hiddenOutside();
  });
});

describe("강의계획서", () => {
  const formSyllabus = { data: [{ type: "table", data: { table: [[{ type: "input", id: "i1", name: "수업 문의" }]] } }] };
  const message = `과학 수업 초안을 써 줘. 문의 ${PHONE}, ${MAIL}`;
  const run = (context) => executeSyllabusDraftSkill({ ...base, message, context: { formSyllabus, ...context } });

  test("요청에 적은 번호와 메일이 남는다", async () => {
    answerWith(() => JSON.stringify({ summary: "문의처를 넣었습니다.", items: [{ field: "수업 문의", value: `[연락처1], [이메일1], ${MADE_UP}` }] }));
    const { draft } = await run();
    expect(draft.items[0].value).toBe(`${PHONE}, ${MAIL}, [연락처]`);
    hiddenOutside();
  });

  test("AI 작업 요청으로 내보낼 때는 가리고, 받은 답에서는 되돌린다", async () => {
    const deps = { runSkill: ({ context, message: said }) => executeSyllabusDraftSkill({ ...base, message: said, context }) };
    const task = { academyId: "test", user: TEACHER, seasonId: "s1", kind: "syllabus", mode: { kind: "syllabus" }, message, history: [], said: message, code: "K7Q2M", people: [] };
    const out = await buildKindRequest({ ...task, context: { formSyllabus } }, deps);
    expect(JSON.stringify(out.aiTask)).not.toMatch(/1234-5678|camp@school/);
    expect(out.aiTask.text).toContain("문의 [연락처1], [이메일1]");
    const text = `[Altsis #K7Q2M]\n${JSON.stringify({ summary: "넣었습니다.", items: [{ field: "수업 문의", value: "[연락처1], [이메일1]" }] })}`;
    const back = await readKindAnswer({ ...task, task: { kind: "syllabus" }, text, replay: out.replay }, deps);
    expect(back.result.draft.items[0].value).toBe(`${PHONE}, ${MAIL}`);
  });
});
