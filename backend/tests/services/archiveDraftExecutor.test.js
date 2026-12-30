/**
 * 기록 초안 실행기(executeArchiveDraftSkill) 특성 시험(#873).
 * 학생별 쓰기(묶음 나누기·generateDraftChunk)와 공통 문구 쓰기를 고정한다.
 * 글 규칙·이름으로 좁히기·근거 관문은 평가 초안과 같다.
 */
jest.mock("../../src/services/aiProvider.js", () =>
  require("../helpers/fakeProvider.js").mockAiProviderModule()
);
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));
jest.mock("../../src/models/index.js", () =>
  require("../helpers/fakeModels.js").mockModelsModule(["Registration"])
);

import { executeArchiveDraftSkill } from "../../src/services/aiSkills.js";
import { answeringGaps } from "../../src/services/evaluationDraftText.js";
import { logAIUsage } from "../../src/services/aiUsage.js";
import { fakeModels } from "../helpers/fakeModels.js";
import { fakeProvider } from "../helpers/fakeProvider.js";
import { academy } from "../fixtures/approvalForm.js";

const TEACHER = { _id: "t1", userId: "teacher01", auth: "member" };
const school = (authTeacher = "viewAndEditStudents") => ({
  _id: "school1",
  formArchive: [
    {
      label: "[시험] 상담 기록",
      authTeacher,
      fields: [
        { label: "관찰 메모", type: "input" },
        { label: "상담 요약", type: "input" },
      ],
    },
  ],
});
const ids = (n) => Array.from({ length: n }, (_, i) => `s${String(i + 1).padStart(2, "0")}`);
const rowsOf = (list, memo = (id) => `${id} 쉬는 시간에 친구들의 질문에 답해 줌`) =>
  list.map((id) => ({ studentId: id, studentName: `학생${id.slice(1)}`, values: { "관찰 메모": memo(id), "상담 요약": "" } }));
const line = (id, text = `${id} 학생은 또래의 질문을 끝까지 듣고 함께 답을 찾는 모습을 보임.`) => `${id}|||상담 요약|||${text}`;
const reply = (list) => [...list.map((id) => line(id)), "END"].join("\n");
const usage = (n) => ({ promptTokens: n, candidatesTokens: n, thoughtsTokens: 0, totalTokens: 2 * n });

const run = ({ list = ids(3), rows, message = "", authTeacher, ...context } = {}) =>
  executeArchiveDraftSkill({
    academyId: "test",
    user: TEACHER,
    academy: academy(),
    season: { _id: "season1" },
    school: school(authTeacher),
    registration: { role: "teacher" },
    context: { archiveLabel: "[시험] 상담 기록", targetLabels: ["상담 요약"], rows: rows ?? rowsOf(list), ...context },
    message,
  });

beforeEach(() => {
  fakeProvider.reset();
  logAIUsage.mockClear();
  fakeModels.reset();
});

describe("① 정상", () => {
  test("학생별 상담 요약 초안을 돌려준다", async () => {
    fakeProvider.reply(reply(ids(3)));
    const out = await run();
    expect(out.skill).toBe("archive-draft");
    expect(out.draft).toMatchObject({ kind: "archive", writeMode: "perStudent", targetLabels: ["상담 요약"], fillEmptyOnly: true });
    expect(out.draft.rows.map((r) => r.studentId)).toEqual(ids(3));
    expect(out.draft.rows[0].values["상담 요약"]).toContain("또래의 질문");
    expect(out.text).toBe("3명 · 상담 요약 기록 초안을 만들었습니다.");
  });

  test("칸 예산(12칸)을 넘으면 묶음으로 나눠 부른다", async () => {
    const list = ids(11);
    fakeProvider.reply(reply(list.slice(0, 10))).reply(reply(list.slice(10)));
    const out = await run({ list });
    expect(fakeProvider.calls).toHaveLength(2);
    expect(fakeProvider.userText(1)).toContain("이번에 출력할 학생 ID: s11\n");
    expect(out.draft.rows).toHaveLength(11);
  });

  test("공통 문구 쓰기는 한 번 불러 같은 문구를 모든 학생에게 넣는다", async () => {
    fakeProvider.reply("상담 요약|||또래와 협력하며 학교생활에 적극적으로 참여함.\nEND");
    const out = await run({ writeMode: "sameText" });
    expect(fakeProvider.calls).toHaveLength(1);
    expect(fakeProvider.userText(0)).toContain("항목라벨|||초안내용");
    expect(out.draft.writeMode).toBe("sameText");
    expect(new Set(out.draft.rows.map((r) => r.values["상담 요약"]))).toEqual(new Set(["또래와 협력하며 학교생활에 적극적으로 참여함."]));
    expect(out.text).toBe("3명에게 동일 문구 초안을 만들었습니다. (상담 요약)");
  });
});

describe("② 프롬프트 계약", () => {
  test("기록 양식·참고 기록·작성 항목·구분자가 들어간다", async () => {
    fakeProvider.reply(reply(ids(3)));
    await run({ message: "배려하는 모습 중심으로" });
    const prompt = fakeProvider.userText(0);
    expect(prompt).toContain("## 기록 양식\n[시험] 상담 기록");
    expect(prompt).toContain("## 작성할 항목\n- 상담 요약 (text)");
    expect(prompt).toContain("## 교사 요청\n배려하는 모습 중심으로");
    expect(prompt).toContain("  - 관찰 메모: s01 쉬는 시간에 친구들의 질문에 답해 줌");
    expect(prompt).toContain("학생ID|||항목라벨|||초안내용");
  });
});

describe("③ 근거·잘못된 입력·응답·오류", () => {
  test("요청이 이름을 들어 좁히면 고른 학생보다 그 말을 따른다", async () => {
    fakeProvider.reply(reply(["s02"]));
    const out = await run({ message: "학생02만 써 줘", studentIds: ids(3) });
    expect(fakeProvider.userText(0)).toContain("이번에 출력할 학생 ID: s02\n");
    expect(out.draft.rows).toHaveLength(1);
  });

  test("참고 기록이 빈 학생은 지어 쓰지 않고 알린다. 모두 비면 모델을 부르지 않고 무엇을 적으면 되는지 답한다", async () => {
    fakeProvider.reply(reply(ids(2)));
    const out = await run({ rows: rowsOf(ids(3), (id) => (id === "s03" ? "" : `${id} 메모`)), contextLabels: ["관찰 메모"] });
    expect(fakeProvider.userText(0)).not.toContain("s03");
    expect(out.text).toContain("학생03 학생은 참고할 기록(관찰 메모)이 비어 있거나");
    fakeProvider.reset();
    const none = await answeringGaps(run)({ rows: rowsOf(ids(2), () => ""), contextLabels: ["관찰 메모"] });
    expect(fakeProvider.calls).toHaveLength(0);
    expect(none).toMatchObject({ draft: null, text: expect.stringContaining("관찰 메모 칸을 채우거나, 본 것을 여기에 바로 적어 주시면") });
  });

  test("앞 꼬리표를 뗀 이름으로 불러도 그 학생만 쓰고, 나머지를 비웠다고 알리지 않는다", async () => {
    fakeProvider.reply(reply(["s02"]));
    const rows = rowsOf(ids(3)).map((row) => ({ ...row, studentName: `[시험] ${row.studentName}` }));
    const out = await run({ message: "학생02만 써 줘", rows });
    expect(out.text).toBe("1명 · 상담 요약 기록 초안을 만들었습니다.");
  });

  test("메모가 비어도 부탁에 함께 한 일을 적었으면 막지 않고 쓴다", async () => {
    fakeProvider.reply(reply(ids(2)));
    const out = await run({ message: "우리 반 모두 텃밭에서 감자를 키웠어. 써 줘", rows: rowsOf(ids(2), () => "") });
    expect(out.draft.rows).toHaveLength(2);
  });

  test("「근거 없음」이라고 답한 학생은 비우고 알린다", async () => {
    fakeProvider.reply([line("s01"), line("s02", "근거 없음"), "END"].join("\n"));
    const out = await run({ list: ids(2) });
    expect(out.draft.rows.map((r) => r.studentId)).toEqual(["s01"]);
    expect(out.text).toContain("학생02 학생은 있는 기록만으로");
  });

  test("양식 이름·권한·대상이 맞지 않으면 모델을 부르지 않는다", async () => {
    await expect(run({ archiveLabel: "" })).rejects.toMatchObject({ status: 400 });
    await expect(run({ archiveLabel: "없는 양식" })).rejects.toMatchObject({ status: 404 });
    await expect(run({ authTeacher: "view" })).rejects.toMatchObject({ status: 403 });
    await expect(run({ rows: rowsOf(ids(2)).map((r) => ({ ...r, values: { "상담 요약": "이미 씀" } })) })).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining("채울 빈 칸이 있는 학생이 없습니다."),
    });
    expect(fakeProvider.calls).toHaveLength(0);
  });

  test("담당 학생만 쓰는 양식이면 등록 정보로 거른다", async () => {
    fakeModels.put("Registration", { _id: "r1", user: "s02" });
    fakeProvider.reply(reply(["s02"]));
    const out = await run({ authTeacher: "viewAndEditMyStudents" });
    expect(out.draft.rows.map((r) => r.studentId)).toEqual(["s02"]);
  });

  test("형식이 어긋난 묶음은 한 번 다시 쓰고, 그래도 없으면 502", async () => {
    fakeProvider.reply("기록입니다").reply(reply(ids(3)));
    const out = await run();
    expect(fakeProvider.calls[1].messages.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(out.draft.rows).toHaveLength(3);

    fakeProvider.reply("기록입니다").reply("여전히 아님");
    await expect(run()).rejects.toMatchObject({ status: 502 });
  });

  test("제공자 오류는 오류 코드를 붙여 던지고 실패 사용량을 남긴다", async () => {
    fakeProvider.fail(Object.assign(new Error("boom"), { status: 401 }));
    await expect(run()).rejects.toMatchObject({ status: 401, code: "AI_INVALID_API_KEY" });
    expect(logAIUsage).toHaveBeenCalledWith("test", expect.objectContaining({ success: false, errorCode: "AI_INVALID_API_KEY" }));
  });
});

describe("④ 사용량 합산", () => {
  test("묶음과 다시 쓰기 호출의 사용량을 모두 더한다", async () => {
    const list = ids(11);
    fakeProvider.reply("기록입니다", usage(1)).reply(reply(list.slice(10)), usage(2)).reply(reply(list.slice(0, 10)), usage(3));
    const out = await run({ list });
    expect(out.draft.rows).toHaveLength(11);
    expect(out.tokenUsage).toEqual(usage(6));
    expect(logAIUsage).toHaveBeenCalledWith("test", expect.objectContaining({ success: true, tokenUsage: usage(6) }));
  });
});
