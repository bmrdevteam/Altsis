/**
 * 실제 초안 스킬이 모델 자리 붙잡기·답 넣기로 도는지(DB 없이 화면 문맥만으로).
 */
import { executeFormDraftSkill, executeFormResponseDraftSkill, executeSyllabusDraftSkill } from "../../src/services/aiSkills.js";
import { captureFirstCall, replyWith, withModelStandIn } from "../../src/services/modelStandIn.js";

const academy = { aiProvider: "openai", aiApiKey: "k", aiModel: "gpt-5" };
const season = { _id: "507f1f77bcf86cd799439011", school: "507f1f77bcf86cd799439012" };
const school = { _id: "507f1f77bcf86cd799439012", schoolId: "S1", schoolName: "별무리" };
const admin = { _id: "u1", auth: "admin", userName: "관리자" };

const capture = async (run) => {
  const standIn = captureFirstCall();
  let error = null;
  try {
    await withModelStandIn(standIn, run);
  } catch (err) {
    error = err;
  }
  return { call: standIn.captured, error };
};

describe("real draft skills through the stand-in", () => {
  test("form-draft: the captured call holds the output format; the answer becomes a form draft", async () => {
    const args = { academyId: "a1", user: admin, academy, season, school, context: { formType: "print", writeMode: "create", aiTaskHandoff: true }, message: "학기 성적표 출력 양식" };
    const { call, error } = await capture(() => executeFormDraftSkill(args));
    expect(error?.message).not.toMatch(/Cannot|undefined/);
    expect(call).toBeTruthy();
    const text = call.messages.map((m) => (typeof m.content === "string" ? m.content : m.content.map((p) => p.text || "").join(""))).join("\n");
    expect(text).toContain("<<<JSON>>>");
    const answer = '<<<JSON>>>\n{"writeMode":"create","formType":"print","title":"성적표","blocks":[{"id":"b1","type":"paragraph","data":{"text":"학기 성적표"}},{"id":"b2","type":"table","data":{"columns":[1,1],"table":[[{"id":"c1","type":"paragraph","isHeader":true,"data":{"text":"이름"}},{"id":"c2","type":"input","name":"이름","data":{"text":""}}]]}}]}\n<<<END>>>';
    const out = await withModelStandIn(replyWith(answer), () => executeFormDraftSkill(args));
    expect(out.draft).toMatchObject({ formType: "print", title: "성적표" });
  });

  test("syllabus-draft: one call for all fields", async () => {
    const formSyllabus = { data: [{ type: "table", data: { table: [[{ type: "input", id: "i1", name: "수업 목표" }, { type: "input", id: "i2", name: "평가 방법" }]] } }] };
    const args = { academyId: "a1", user: admin, academy, season, school, context: { formSyllabus, aiTaskHandoff: true }, message: "목표와 평가 방법 초안" };
    const { call, error } = await capture(() => executeSyllabusDraftSkill(args));
    expect(error?.message || "").not.toMatch(/Cannot read|is not a function/);
    expect(error).toBeTruthy();
    expect(call).toBeTruthy();
    const text = JSON.stringify(call.messages);
    expect(text).toContain("수업 목표");
    expect(text).toContain("평가 방법");
    const out = await withModelStandIn(replyWith('{"summary":"초안","items":[{"field":"수업 목표","value":"생명을 존중한다"},{"field":"평가 방법","value":"관찰과 보고서"}]}'), () => executeSyllabusDraftSkill(args));
    expect(JSON.stringify(out.draft)).toContain("생명을 존중한다");
  });

  test("form-response-draft: fields and output markers are captured; the answer becomes field values", async () => {
    const teacher = { _id: "u2", auth: "member", userName: "교사" };
    const fields = [{ fieldId: "f1", type: "textarea", label: "독서 감상" }, { fieldId: "f2", type: "text", label: "책 제목" }];
    const args = { academyId: "a1", user: teacher, academy, season, school, context: { fields, formTitle: "독서 감상문", aiTaskHandoff: true }, message: "어린 왕자 감상문" };
    const { call } = await capture(() => executeFormResponseDraftSkill(args));
    expect(call).toBeTruthy();
    const text = JSON.stringify(call.messages);
    expect(text).toContain("f1");
    expect(text).toContain("<<<FIELD");
    const out = await withModelStandIn(replyWith("<<<FIELD f1 type=textarea>>>\n별을 보는 마음이 남았어요.\n<<<END_FIELD>>>\n<<<FIELD f2 type=text>>>\n어린 왕자\n<<<END_FIELD>>>"), () => executeFormResponseDraftSkill(args));
    expect(JSON.stringify(out.draft)).toContain("별을 보는 마음");
    expect(JSON.stringify(out.draft)).toContain("어린 왕자");
  });

  test("form-response-draft 기안문: the outside AI sees reading text and the write spots, not template HTML or base64 (2026-12-20)", async () => {
    const teacher = { _id: "u2", auth: "member", userName: "교사" };
    const logo = `data:image/png;base64,${"iVBORw0KGgo".repeat(400)}`;
    const template = `<table><tbody><tr><td><img src="${logo}"></td><td><p>수신</p></td><td><p>내부결재</p></td></tr><tr><td><p>제목</p></td><td><p>(작성)</p></td></tr></tbody></table><p>가. 일시: (일시 입력)</p><p>(본문 작성)</p>`;
    const fields = [{ fieldId: "7a4ff4d7-edbe-48d9-9e4d-b123456fe689", type: "docResponse", label: "기안문", template }];
    const args = { academyId: "a1", user: teacher, academy, season, school, context: { fields, formTitle: "결재 시스템", writeMode: "refine", currentResponses: { [fields[0].fieldId]: template }, aiTaskHandoff: true }, message: "병원비 지출 결의, 12월 18일, 3만 원" };
    const { call, error } = await capture(() => executeFormResponseDraftSkill(args));
    if (!call) throw error;
    const text = call.messages.map((m) => (typeof m.content === "string" ? m.content : m.content.map((p) => p.text || "").join(""))).join("\n");
    expect(text).not.toMatch(/iVBORw0KGgo|<table><tbody>/);
    expect(text).toContain("<<<DOC");
    expect(text).toContain("2. (일시 입력)");
    expect(text.length).toBeLessThan(12000);
  });
});
