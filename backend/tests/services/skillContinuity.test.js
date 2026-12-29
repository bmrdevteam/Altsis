/** 스킬이 앞 초안·붙여 넣은 글을 알아보는가(#2953 #2959 #2960). */
jest.mock("../../src/services/aiProvider.js", () =>
  require("../helpers/fakeProvider.js").mockAiProviderModule()
);
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));

import { executeDocumentReviewSkill, executeSyllabusDraftSkill } from "../../src/services/aiSkills.js";
import { reviewTarget } from "../../src/services/alterReviewTarget.js";
import { syllabusRevision } from "../../src/services/alterSyllabusRevise.js";
import { wrongSpokenSums } from "../../src/services/docForm/sums.js";
import { fakeProvider } from "../helpers/fakeProvider.js";
import { academy } from "../fixtures/approvalForm.js";

const NAMES = ["수업목표", "1주차 학습내용", "7주차 학습내용"];
const fields = NAMES.map((name) => ({ id: `id-${name}`, name }));
const prior = NAMES.map((field) => ({ field, value: `${field} 앞 글` }));
const LETTER = `이 가정통신문 초안을 검토해 줘. 틀린 곳이 있으면 다 알려 줘.
2학년 현장체험학습 안내
1. 일시: 2027년 3월 15일(수) 08:30 ~ 16:30
2. 장소: 국립중앙과학관
3. 대상: 2학년 전체 학생 48명
4. 참가비: 체험비 25,000원 + 식비 8,000원 = 합계 35,000원`;

const base = { academyId: "test", user: { _id: "u1", userId: "teacher01" }, academy: academy(), season: null, school: null };
const sentText = () => JSON.stringify(fakeProvider.calls[0]);

beforeEach(() => fakeProvider.reset());

describe("강의계획서 이어 고치기", () => {
  test("말한 칸만 쓰고 나머지는 앞 초안 글을 그대로 낸다", async () => {
    fakeProvider.reply(JSON.stringify({ summary: "7주차에 요약을 붙였습니다.", items: [{ field: "7주차 학습내용", value: "7주차 학습내용 앞 글\n요약" }] }));
    const out = await executeSyllabusDraftSkill({
      ...base,
      context: { formSyllabus: { data: [{ type: "table", data: { table: fields.map((one) => [{ type: "input", ...one }]) } }] }, priorItems: prior },
      message: "7주차 핵심 내용을 3줄로 요약해서 문서 끝에 붙여 줘",
    });
    expect(fakeProvider.calls).toHaveLength(1);
    expect(sentText()).toContain("1주차 학습내용 앞 글");
    expect(out.draft.items.map((one) => one.value)).toEqual(["수업목표 앞 글", "1주차 학습내용 앞 글", "7주차 학습내용 앞 글\n요약"]);
  });
  test("앞 초안이 없으면 없고, 화면에서 고친 값이 앞 초안보다 새것이다", () => {
    expect(syllabusRevision({ fields, prior: [], message: "7주차 고쳐 줘" })).toBeNull();
    const revision = syllabusRevision({ fields, prior, screen: { "id-수업목표": "화면에서 고친 목표" }, message: "7주차에 표를 넣어 줘" });
    expect(revision.fields.map((one) => one.name)).toEqual(["7주차 학습내용"]);
    expect(revision.finish([])[0].value).toBe("화면에서 고친 목표");
    expect(syllabusRevision({ fields, prior, message: "더 쉽게 다듬어 줘" }).fields).toHaveLength(3);
  });
});

describe("묶음 이름이 붙은 주차 칸(#2953 재시험)", () => {
  const weeks = ["총괄목표", ...Array.from({ length: 11 }, (_, i) => `학습내용.${i + 1}주차`)];
  const rows = weeks.map((name) => ({ id: name, name }));
  const drafted = weeks.map((field) => ({ field, value: `${field} 앞 글` }));
  const ask = (message) => syllabusRevision({ fields: rows, prior: drafted, message });
  test("「7주차」로 그 칸만 고르고, 11주차를 1주차로 읽지 않는다", () => {
    expect(ask("7주차에 넣은 「판 구조론 1차시(45분)」에 비교하는 표를 추가해 줘.").fields.map((one) => one.name)).toEqual(["학습내용.7주차"]);
    expect(ask("11주차를 짧게 줄여 줘").fields.map((one) => one.name)).toEqual(["학습내용.11주차"]);
  });
  test("나눠 쓴 턴의 요약은 실제로 달라진 칸을 말한다", () => {
    const { finish, summary } = ask("전체를 다듬어 줘");
    expect(summary(finish([{ field: "학습내용.7주차", value: "표" }]), "표는 넣지 않았습니다", 2)).toContain("학습내용.7주차. 나머지는");
    expect(summary(finish([]), "그대로", 1)).toBe("그대로");
  });
  test("긴 칸을 자르지 않는다", async () => {
    const long = `${"표 한 줄. ".repeat(300)}정리`;
    fakeProvider.reply(JSON.stringify({ summary: "s", items: [{ field: "학습내용.7주차", value: long }] }));
    const table = rows.map((one) => [{ type: "input", ...one }]);
    const out = await executeSyllabusDraftSkill({ ...base, context: { formSyllabus: { data: [{ type: "table", data: { table } }] }, priorItems: drafted }, message: "7주차에 표를 넣어 줘" });
    expect(out.draft.items.find((one) => one.field === "학습내용.7주차").value).toBe(long);
  });
});

describe("문서 점검의 대상", () => {
  test("붙여 넣은 글이 대상이고 화면 문서의 제목은 대상이 아니다", async () => {
    fakeProvider.reply(JSON.stringify({ summary: "s", overallLevel: "fair", items: [{ field: "참가비 · 합계", level: "needs_work", comment: "c" }] }));
    await executeDocumentReviewSkill({ ...base, context: { pageType: "docs", documentTitle: "방과후 신청 확인서", documentText: "성명:" }, message: LETTER });
    expect(sentText()).toContain("- 제목: (없음)");
    expect(sentText()).toContain("화면에 열려 있던 문서 (점검 대상 아님)");
    expect(sentText()).toContain("35,000원이 아니라 33,000원");
  });
  test("붙여 넣은 글이 없으면 화면 문서가 대상이다", () => {
    expect(reviewTarget({ title: "안내", text: "본문", message: "이 문서 점검해 줘" })).toEqual({ title: "안내", text: "본문", aside: "" });
  });
});

test("글줄에 더하기로 적은 금액만 셈한다", () => {
  expect(wrongSpokenSums("25,000원 + 8,000원 = 33,000원")).toEqual([]);
  expect(wrongSpokenSums("4. 참가비: 25,000원 + 8,000원 = 합계 35,000원(삼만오천원)")).toHaveLength(1);
  expect(wrongSpokenSums("3명 × 1,000원 + 500원 = 4,000원\n1 + 1 = 3")).toEqual([]);
});
