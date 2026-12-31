/**
 * runAlterSkill의 초안 스킬별 분기 결과 모양 시험(#873).
 * 실행기마다 돌려주는 값(provider·modelName 등)이 달라도, runAlterSkill은 다섯 키로 맞춰 내보낸다.
 * 커널 추출(#874)이 이 모양을 바꾸지 않는지 지킨다.
 */
jest.mock("../../src/services/aiProvider.js", () =>
  require("../helpers/fakeProvider.js").mockAiProviderModule()
);
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));
jest.mock("../../src/models/index.js", () =>
  require("../helpers/fakeModels.js").mockModelsModule(["Syllabus", "AltForm", "Board", "AltSheetRow"])
);
jest.mock("../../src/services/courseActivityEvidence.js", () => ({
  loadCourseActivityEvidence: async () => ({ byStudent: new Map(), activities: 0 }),
}));
jest.mock("../../src/services/seasonAiAccess.js", () => ({
  __esModule: true,
  resolveAlterContext: jest.fn(),
  loadGuidelinesTemplateContext: async () => ({}),
  withoutSeason: () => "",
}));

import { runAlterSkill } from "../../src/services/aiSkills.js";
import { resolveAlterContext } from "../../src/services/seasonAiAccess.js";
import { fakeModels } from "../helpers/fakeModels.js";
import { fakeProvider } from "../helpers/fakeProvider.js";
import { academy, approvalContext, goodReply } from "../fixtures/approvalForm.js";

const USER = { _id: "t1", userId: "teacher01", auth: "manager", schools: [{ school: "school1", schoolAuth: "manager" }] };
const KEYS = ["draft", "review", "skill", "text", "tokenUsage"];
const usage = { promptTokens: 2, candidatesTokens: 2, thoughtsTokens: 0, totalTokens: 4 };
const json = (obj) => `<<<JSON>>>\n${JSON.stringify(obj)}\n<<<END>>>`;
const label = (id, text) => ({ id, type: "paragraph", isHeader: true, data: { text } });

const CASES = [
  {
    skill: "syllabus-draft",
    kind: "syllabus",
    reply: JSON.stringify({ summary: "요약", items: [{ field: "수업목표", value: "토론으로 근거를 세운다" }] }),
    context: { formSyllabus: { data: [{ type: "table", data: { table: [[{ type: "input", id: "g", name: "수업목표" }]] } }] } },
    message: "토론 수업 초안",
  },
  {
    skill: "evaluation-draft",
    kind: "evaluation",
    reply: "s01|||멘토평가|||학생이 실험 결과를 표로 정리하며 근거를 찾아 설명함.\nEND",
    context: {
      syllabusId: "syl1",
      formEvaluation: [{ label: "멘토평가", type: "input" }],
      csv: "ID,이름,멘토평가\ns01,학생01,",
    },
  },
  {
    skill: "archive-draft",
    kind: "archive",
    reply: "s01|||상담 요약|||또래의 질문을 끝까지 듣고 함께 답을 찾음.\nEND",
    context: { archiveLabel: "[시험] 상담 기록", rows: [{ studentId: "s01", studentName: "학생01", values: {} }] },
    message: "학생01은 또래의 질문을 끝까지 들어 줘. 써 줘",
  },
  { skill: "document-draft", kind: "document", reply: "<<<TITLE>>>\n안내\n<<<CONTENT>>>\n본문\n<<<END>>>", message: "안내문 써 줘" },
  {
    skill: "document-review",
    kind: null,
    reply: JSON.stringify({ summary: "좋습니다", overallLevel: "good", items: [] }),
    context: { documentText: "점검할 본문" },
  },
  { skill: "form-response-draft", kind: "form-response", reply: goodReply(), context: approvalContext(), message: "교재 24,300원" },
  {
    skill: "activity-draft",
    kind: "activity",
    reply: json({ title: "신청", fields: [{ label: "참가 여부", type: "radio", options: ["참가", "불참"] }] }),
    message: "참가 신청 활동",
  },
  {
    skill: "form-draft",
    kind: "form",
    reply: json({
      writeMode: "create",
      title: "신청서",
      blocks: [{ id: "b1", type: "table", data: { columns: [1, 1], table: [[label("c1", "이름"), { id: "c2", type: "input", name: "이름", data: { text: "" } }]] } }],
    }),
    message: "신청서 양식",
  },
  {
    skill: "assessment-grade",
    kind: "assessment-grade",
    reply: json({ byField: { f1: { score: 3 } }, final: { comment: "좋음" } }),
    context: { formId: "form1", rowId: "row1" },
  },
];

beforeEach(() => {
  fakeProvider.reset();
  fakeModels.reset();
  fakeModels.put("Syllabus", { _id: "syl1", season: "season1", teachers: [{ _id: "t1" }] });
  fakeModels.put("AltForm", {
    _id: "form1",
    isActive: true,
    board: "board1",
    settings: { assessmentMode: true },
    fields: [{ _id: "f1", label: "단답", gradingMethod: "manual_score", points: 5 }],
  });
  fakeModels.put("Board", { _id: "board1", school: "school1" });
  fakeModels.put("AltSheetRow", { _id: "row1", form: "form1", isActive: true, data: { f1: "광합성" } });
  resolveAlterContext.mockResolvedValue({
    academy: academy(),
    season: { _id: "season1" },
    school: {
      _id: "school1",
      formArchive: [{ label: "[시험] 상담 기록", authTeacher: "viewAndEditStudents", fields: [{ label: "상담 요약", type: "input" }] }],
    },
    registration: { role: "teacher", permissionEvaluationV2: true },
  });
});

test.each(CASES)("$skill: 다섯 키로 맞춘 결과를 돌려준다", async ({ skill, kind, reply, context = {}, message = "" }) => {
  fakeProvider.reply(reply, usage);
  const out = await runAlterSkill({ academyId: "test", user: USER, skill, seasonId: "season1", context, message });
  expect(Object.keys(out).sort()).toEqual(KEYS);
  expect(out.skill).toBe(skill);
  expect(typeof out.text).toBe("string");
  expect(out.text.length).toBeGreaterThan(0);
  expect(out.tokenUsage).toEqual(usage);
  if (kind) {
    expect(out.draft.kind).toBe(kind);
    expect(out.review).toBeNull();
  } else {
    expect(out.draft).toBeNull();
    expect(out.review).toMatchObject({ overallLevel: "good", summary: "좋습니다" });
  }
  expect(resolveAlterContext).toHaveBeenCalledWith("test", USER, "season1", expect.objectContaining({ allowStudent: false }));
});

test("모델 전에 본 입력 모자람은 오류 대신 그 안내를 답으로 돌려준다(2026-12-21 sk-rev-thin, 다른 오류는 registry 시험이 본다)", async () => {
  await expect(runAlterSkill({ academyId: "test", user: USER, skill: "document-draft", seasonId: "season1", message: "" })).resolves.toMatchObject({
    skill: "document-draft",
    text: "초안에 쓸 정보를 입력하거나 파일을 첨부해 주세요.",
    draft: null,
    tokenUsage: null,
  });
});
