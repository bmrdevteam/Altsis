/** 견본은 맞는 부탁에 한 편만 보이고, 견본의 이름이 결과에 새면 짚는다. */
import {
  exemplarKind,
  exemplarLeaks,
  exemplarNote,
  proposalBodyNote,
} from "../../src/alter/core/exemplars.js";
import { loadDocTemplate } from "../../src/alter/tools/lib/docTemplate.js";
import { loadToolPrereadParts } from "../../src/alter/agent/toolPrereads.js";

test.each([
  ["독서 캠프 결과 보고서 써 줘", "report"],
  ["학부모 총회 가정통신문 써 줘", "parent-letter"],
  ["중1 과학 45분 수업안 짜 줘", "lesson-plan"],
  ["어머니께 보낼 문자 써 줘", ""],
  ["회의록 정리해 줘", "minutes"],
  ["중2 사회 활동지 만들어 줘", "worksheet"],
  ["교내 체육대회 운영 계획서 만들어 줘", "event-plan"],
  ["대안학교 중등 강의계획서 만들어 줘", ""],
  ["방송실 물품 구입 품의서 써 줘", "proposal"],
  ["품의는 590,000원이었어. 결과 보고서 써 줘", "report"],
  ["중3 역사 2학기 평가 계획서 써 줘", "assessment-plan"],
  ["중1 과학 단원평가지 만들어 줘", "exam"],
  ["사회 수행평가 안내문이랑 채점 기준표 만들어 줘", "task"],
  ["국어 수행평가 계획 세워 줘", "assessment-plan"],
  ["학교 평가지표 정리해 줘", ""],
  ["이번 주 일정 알려 줘", ""],
])("%s → %s", (said, kind) => {
  expect(exemplarKind(said)).toBe(kind);
  expect(exemplarNote(said) !== "").toBe(kind !== "");
});

test("견본은 끝까지 실린다", async () => {
  const said = "독서 캠프 결과 보고서 써 줘";
  const { facts } = await loadToolPrereadParts({
    ctx: { user: null },
    message: said,
    tools: [{ name: "write_document", preread: loadDocTemplate }],
  });
  expect(facts).toContain("</견본>");
  expect(facts.length).toBeLessThan(8000);
});

test("견본의 이름은 받은 적이 없을 때만 샌 것이다", () => {
  expect(
    exemplarLeaks("장소: 솔내천 생태공원", "체험학습 보고서 써 줘"),
  ).toHaveLength(1);
  expect(
    exemplarLeaks("장소: 솔내천 생태공원", "솔내천 체험학습 보고서 써 줘"),
  ).toEqual([]);
  expect(exemplarLeaks("장소: 도서관")).toEqual([]);
});

test("결재 양식에는 품의·행사 결재·공문의 견본을 본문만 보인다", () => {
  expect(proposalBodyNote("과학관에 견학을 신청하는 공문 기안해 줘")).toContain("귀 도서관에 전시하고자");
  expect(proposalBodyNote("체육대회 실시 계획 내부결재 기안문 써 줘")).toContain("(내부결재 기안문)");
  const note = proposalBodyNote("비커 구입 기안 채워 줘");
  expect(note).toContain("소요 예산");
  expect(note).not.toContain("blocks");
  expect(proposalBodyNote("휴가 신청서 채워 줘")).toBe("");
});
