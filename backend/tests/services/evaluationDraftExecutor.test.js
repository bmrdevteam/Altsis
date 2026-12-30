/**
 * 평가 초안 실행기(executeEvaluationDraftSkill) 특성 시험(#873).
 * 묶음 나누기(generateDraftChunk), 이름으로 좁히기(namedStudentsOnly), 근거 없음 관문을 고정한다.
 * 수업 계획서는 가짜 모델로, 수업 활동 근거는 가짜 함수로 준다.
 */
jest.mock("../../src/services/aiProvider.js", () =>
  require("../helpers/fakeProvider.js").mockAiProviderModule()
);
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));
jest.mock("../../src/models/index.js", () =>
  require("../helpers/fakeModels.js").mockModelsModule(["Syllabus"])
);
jest.mock("../../src/services/courseActivityEvidence.js", () => ({
  loadCourseActivityEvidence: jest.fn(async () => ({ byStudent: new Map(), activities: 0 })),
}));

import { executeEvaluationDraftSkill } from "../../src/services/aiSkills.js";
import { logAIUsage } from "../../src/services/aiUsage.js";
import { loadCourseActivityEvidence } from "../../src/services/courseActivityEvidence.js";
import { fakeModels } from "../helpers/fakeModels.js";
import { fakeProvider } from "../helpers/fakeProvider.js";
import { academy } from "../fixtures/approvalForm.js";

const TEACHER = { _id: "t1", userId: "teacher01", auth: "member" };
const FORM = [
  { label: "자기평가", type: "input", authOption: "editByStudent" },
  { label: "멘토평가", type: "input" },
];
const ids = (n) => Array.from({ length: n }, (_, i) => `s${String(i + 1).padStart(2, "0")}`);
const csvOf = (list, self = (id) => `${id} 자기평가: 발표 준비를 꼼꼼히 했고 실험 결과를 표로 정리했다`) =>
  ["ID,이름,자기평가,멘토평가", ...list.map((id) => `${id},학생${id.slice(1)},${self(id)},`)].join("\n");
const draftLine = (id, text = `학생이 ${id} 발표 자료를 스스로 찾아 정리하며 탐구 과정을 성실히 이어 감.`) =>
  `${id}|||멘토평가|||${text}`;
const reply = (list, text) => [...list.map((id) => draftLine(id, text)), "END"].join("\n");
const usage = (n) => ({ promptTokens: n, candidatesTokens: n, thoughtsTokens: 0, totalTokens: 2 * n });

const run = ({ list = ids(3), csv, message = "", ...context } = {}) =>
  executeEvaluationDraftSkill({
    academyId: "test",
    user: TEACHER,
    academy: academy(),
    season: { _id: "season1", school: "school1" },
    school: null,
    registration: { permissionEvaluationV2: true },
    context: {
      syllabusId: "syl1",
      formEvaluation: FORM,
      targetLabels: ["멘토평가"],
      contextLabels: ["자기평가"],
      csv: csv ?? csvOf(list),
      ...context,
    },
    message,
  });

beforeEach(() => {
  fakeProvider.reset();
  logAIUsage.mockClear();
  loadCourseActivityEvidence.mockReset();
  loadCourseActivityEvidence.mockImplementation(async () => ({ byStudent: new Map(), activities: 0 }));
  fakeModels.reset();
  fakeModels.put("Syllabus", { _id: "syl1", season: "season1", classTitle: "[시험] 과학탐구", teachers: [{ _id: "t1" }] });
});

describe("① 정상", () => {
  test("학생별 멘토평가 초안과 CSV를 표 순서대로 돌려준다", async () => {
    fakeProvider.reply(reply(["s03", "s01", "s02"]));
    const out = await run();
    expect(out.skill).toBe("evaluation-draft");
    expect(out.draft).toMatchObject({ kind: "evaluation", syllabusId: "syl1", classTitle: "[시험] 과학탐구", targetLabels: ["멘토평가"], fillEmptyOnly: true });
    expect(out.draft.rows.map((r) => r.studentId)).toEqual(["s01", "s02", "s03"]);
    expect(out.draft.rows[0].values["멘토평가"]).toContain("발표 자료");
    expect(out.draft.csv.split("\n")[0]).toContain("멘토평가");
    expect(out.draft.skipped).toEqual([]);
    expect(out.text).toBe("3명 · 멘토평가 초안을 만들었습니다.");
  });

  test("칸 예산(12칸)을 넘으면 학생을 묶음으로 나눠 부른다", async () => {
    const list = ids(12);
    fakeProvider.reply(reply(list.slice(0, 10))).reply(reply(list.slice(10)));
    const out = await run({ list });
    expect(fakeProvider.calls).toHaveLength(2);
    expect(fakeProvider.userText(0)).toContain(`이번에 출력할 학생 ID: ${list.slice(0, 10).join(", ")}`);
    expect(fakeProvider.userText(1)).toContain("이번에 출력할 학생 ID: s11, s12");
    expect(out.draft.rows).toHaveLength(12);
  });

  test("요청이 이름을 들어 「만」이라고 하면 그 학생만 쓴다", async () => {
    fakeProvider.reply(reply(["s02"]));
    const out = await run({ message: "학생02만 써 줘", studentIds: ["s01", "s02", "s03"] });
    expect(fakeProvider.userText(0)).toContain("이번에 출력할 학생 ID: s02\n");
    expect(out.draft.rows.map((r) => r.studentId)).toEqual(["s02"]);
    expect(out.text).toContain("요청에 적은 학생02 학생만 대상으로 했습니다(패널에서 고른 3명 대신).");
  });
});

describe("② 프롬프트 계약", () => {
  test("참고 평가·작성 항목·구분자·수업 활동 근거가 들어간다", async () => {
    loadCourseActivityEvidence.mockResolvedValueOnce({ byStudent: new Map([["s01", ["퀴즈 「광합성」 9/10점"]]]), activities: 1 });
    fakeProvider.reply(reply(["s01", "s02", "s03"]));
    const out = await run({ message: "탐구 태도 중심으로" });
    const prompt = fakeProvider.userText(0);
    expect(prompt).toContain("## 수업\n[시험] 과학탐구");
    expect(prompt).toContain("- 멘토평가 (text)");
    expect(prompt).toContain("## 교사 요청\n탐구 태도 중심으로");
    expect(prompt).toContain("학생ID|||항목라벨|||초안내용");
    expect(prompt).toContain("  - 자기평가: s01 자기평가: 발표 준비를 꼼꼼히 했고 실험 결과를 표로 정리했다");
    expect(prompt).toContain("  - 퀴즈 「광합성」 9/10점");
    // 활동이 없다고 적어 주면 「활동 기록이 확인되지 않아」가 학생 글에 옮겨졌다(2026-12-29 측정).
    expect(prompt.match(/수업 활동 기록\(/g)).toHaveLength(1);
    expect(prompt).not.toContain("낸 활동 없음");
    expect(fakeProvider.calls[0].systemInstruction).toContain("Never copy reference sentences verbatim.");
    expect(out.text).toContain("이 수업 보드 활동 1개의 결과를 근거로 읽었습니다.");
  });
});

describe("학생 기록에 남는 글", () => {
  test("자료 사정을 말하는 문장만 빼고, 기록이 있는 학생을 기록이 비었다고 알리지 않는다", async () => {
    fakeProvider.reply([
      draftLine("s01", "실험 결과를 표로 정리해 설명함. 수업 활동 기록은 확인되지 않아 추가 관찰이 필요함."),
      draftLine("s02", "수업 활동 기록이 남아 있지 않아 과정은 확인하기 어려움."),
      "END",
    ].join("\n"));
    const out = await run();
    expect(out.draft.rows.map((r) => r.values.멘토평가)).toEqual(["실험 결과를 표로 정리해 설명함."]);
    // s02는 버린 글, s03은 모델이 줄을 빠뜨린 학생
    expect(out.text).toContain("학생02, 학생03 학생은 있는 기록만으로 쓸 만한 글이 나오지 않아 비워 두었습니다.");
    expect(out.text).not.toContain("비어 있");
    expect(out.draft.skipped.map((r) => r.studentId)).toEqual(["s02", "s03"]);
  });

  test("다시 쓰기에는 지금 쓰인 글을 근거로 주고, 빈칸만 채울 때는 주지 않는다", async () => {
    const csv = "ID,이름,자기평가,멘토평가\ns01,학생01,,실험 과정을 차례대로 기록하고 오차의 원인을 스스로 찾음.";
    fakeProvider.reply(reply(["s01"], "실험 과정을 차례대로 기록하고 오차의 원인을 스스로 찾음. 결과를 표로 정리함."));
    const out = await run({ csv, fillEmptyOnly: false });
    expect(fakeProvider.userText(0)).toContain("지금 쓰인 글(교사가 본 사실. 빠뜨리지 말 것):\n  - 멘토평가: 실험 과정을 차례대로 기록하고 오차의 원인을 스스로 찾음.");
    expect(out.draft.rows).toHaveLength(1);
    fakeProvider.reset();
    fakeProvider.reply(reply(["s01"]));
    await run();
    expect(fakeProvider.userText(0)).not.toContain("지금 쓰인 글(");
  });

  test("문체는 하나로: 이미 쓰인 글이 「~습니다」면 그대로, 없으면 명사형", async () => {
    fakeProvider.reply(reply(ids(3)));
    await run();
    expect(fakeProvider.userText(0)).toContain("「~함」「~임」");
    fakeProvider.reset();
    fakeProvider.reply(reply(["s02"]));
    await run({ csv: "ID,이름,자기평가,멘토평가\ns01,학생01,자기 글,실험 결과를 표로 정리해 친구들에게 설명했습니다.\ns02,학생02,자기 글이 있다," });
    expect(fakeProvider.userText(0)).toContain("모든 문장을 「~했습니다」「~입니다」로 끝냄");
    expect(fakeProvider.userText(0)).not.toContain("「~함」「~임」");
  });
});

describe("③ 근거 없음·잘못된 응답·오류", () => {
  test("참고 칸이 빈 학생은 모델에 보내지 않고 건너뛴 학생으로 알린다", async () => {
    fakeProvider.reply(reply(["s01", "s03"]));
    const out = await run({ csv: csvOf(ids(3), (id) => (id === "s02" ? "" : `${id} 자기평가: 실험을 반복함`)) });
    expect(fakeProvider.userText(0)).not.toContain("s02");
    expect(out.draft.skipped).toEqual([{ studentId: "s02", studentName: "학생02" }]);
    expect(out.text).toContain("학생02 학생은 참고할 기록(자기평가)이 비어 있거나 근거가 모자라");
  });

  test("모두 근거가 없으면 모델을 부르지 않고 채울 칸을 알려 400", async () => {
    await expect(run({ csv: csvOf(ids(2), () => "") })).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining("자기평가 칸을 채우거나, 본 것을 여기에 바로 적어 주시면"),
      needsNotes: true,
    });
    expect(fakeProvider.calls).toHaveLength(0);
  });

  test("칸은 비었어도 요청에 그 학생 이야기를 적었으면 그 말로 쓴다", async () => {
    fakeProvider.reply(reply(["s01"]));
    const out = await run({ csv: csvOf(ids(2), () => ""), message: "학생01은 빨대로 분광기를 만들어 햇빛을 비교했어. 써 줘" });
    expect(out.draft.rows.map((r) => r.studentId)).toEqual(["s01"]);
    expect(out.draft.skipped).toEqual([{ studentId: "s02", studentName: "학생02" }]);
  });

  test("근거가 없다고 실토한 초안과 참고를 베낀 초안은 버리고, 모두 버리면 400", async () => {
    fakeProvider.reply(
      [
        draftLine("s01", "제공된 자료만으로는 확인하기 어렵습니다."),
        draftLine("s02", "s02 자기평가: 발표 준비를 꼼꼼히 했고 실험 결과를 표로 정리했다"),
        draftLine("s03"),
        "END",
      ].join("\n")
    );
    const out = await run();
    expect(out.draft.rows.map((r) => r.studentId)).toEqual(["s03"]);
    expect(out.draft.skipped.map((r) => r.studentId)).toEqual(["s01", "s02"]);

    fakeProvider.reply([draftLine("s01", "자료만으로는 확인하기 어렵습니다."), "END"].join("\n"));
    await expect(run({ list: ["s01"] })).rejects.toMatchObject({ status: 400, code: "AI_GENERATION_FAILED" });
  });

  test("형식이 어긋난 묶음은 한 번 다시 쓰게 한다", async () => {
    fakeProvider.reply("초안을 썼습니다.").reply(reply(ids(3)));
    const out = await run();
    expect(fakeProvider.calls[1].messages.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(out.draft.rows).toHaveLength(3);
  });

  test("권한·입력이 맞지 않으면 모델을 부르지 않는다", async () => {
    await expect(run({ syllabusId: "" })).rejects.toMatchObject({ status: 400 });
    await expect(
      executeEvaluationDraftSkill({ academyId: "test", user: { _id: "other", auth: "member" }, academy: academy(), season: { _id: "season1" }, registration: { permissionEvaluationV2: true }, context: { syllabusId: "syl1", formEvaluation: FORM, csv: csvOf(ids(1)) } })
    ).rejects.toMatchObject({ status: 403 });
    await expect(run({ targetLabels: ["자기평가"] })).rejects.toMatchObject({ status: 400, message: "초안을 작성할 평가 항목이 없습니다." });
    expect(fakeProvider.calls).toHaveLength(0);
  });

  test("모든 묶음이 실패하면 첫 오류를 던지고 실패 사용량을 남긴다", async () => {
    fakeProvider.fail(Object.assign(new Error("boom"), { status: 401 }));
    await expect(run()).rejects.toMatchObject({ status: 401, code: "AI_INVALID_API_KEY" });
    expect(logAIUsage).toHaveBeenCalledWith("test", expect.objectContaining({ success: false, errorCode: "AI_INVALID_API_KEY" }));
  });
});

describe("④ 사용량 합산", () => {
  test("묶음과 다시 쓰기 호출의 사용량을 모두 더한다", async () => {
    const list = ids(12);
    fakeProvider
      .reply("초안을 썼습니다.", usage(1))
      .reply(reply(list.slice(10)), usage(2))
      .reply(reply(list.slice(0, 10)), usage(3));
    const out = await run({ list });
    expect(out.draft.rows).toHaveLength(12);
    expect(out.tokenUsage).toEqual(usage(6));
    expect(logAIUsage).toHaveBeenCalledWith("test", expect.objectContaining({ success: true, tokenUsage: usage(6) }));
  });
});
