/** 바로 할 수 있는 일을 되묻지 않는다(2026-12-28 chain2). */
import { alreadyTableNote } from "../../core/unwrittenEdit.js";
import { createFinalChecks } from "../finalChecks.js";
import { requiredReads } from "../requiredReads.js";
import gradeResponses from "../../tools/defs/gradeResponses.tool.js";
import { givenAskFirst, GRADE_AGAIN } from "../../tools/lib/givenAskGuard.js";

const prior = { title: "텃밭 운영안", content: "# 텃밭 운영안\n\n## 준비물\n| 이름 | 수량 |\n|---|---|\n| 삽 | 3 |\n\n## 한도\n한 집당 4포기" };
const byName = new Map([["write_document", { readOnly: true }], ["edit_document", { readOnly: true }], ["search_school_data", { readOnly: true }]]);
const turn = (more) => ({ draft: null, confirmation: null, called: new Set(), read: new Set(), unread: () => [], byName, priorDoc: prior, userMessage: "준비물만 표로 바꿔 줘", ...more });

test("고칠 곳을 말했는데 글로 되물으면 학교 자료 검색이 아니라 문서 고치기로 돌려보낸다", () => {
  const text = "준비물은 이미 표입니다. 학교 기준은 확인할 수 없습니다. 어떻게 바꿀지 알려 주세요.";
  const hit = createFinalChecks().next(text, turn());
  expect(hit.id).toBe("read");
  expect(hit.payload.note).toContain("edit_document");
  expect(hit.payload.note).not.toContain("search_school_data");
  expect(createFinalChecks().next("준비물은 세 가지입니다.", turn({ userMessage: "준비물이 몇 가지야?" }))).toBeNull();
  expect(createFinalChecks().next(text, turn({ draft: { kind: "document" } }))).toBeNull();
  expect(alreadyTableNote("준비물만 표로 바꿔 줘", prior)).toContain("이미 부탁한 꼴");
  expect(alreadyTableNote("준비물만 표로 바꿔 줘", { content: "준비물: 삽" })).toBe("");
});

test("답에서 수의 임자가 바뀌면 다시 쓰게 한다", () => {
  const hit = createFinalChecks().next("한 사람이 4포기를 심어요.", turn({ userMessage: "아이들이 읽을 글도 써 줘" }));
  expect(hit.payload.note).toContain("한 집");
});

test("문서를 낸 뒤 다음 일을 고르게 하는 카드는 한 번 돌려보내고, 남은 일의 값은 묻게 둔다", () => {
  const ctx = (facts) => ({ userMessage: "평가지도 필요해", turnFacts: { docNow: prior, slipTold: true, ...facts } });
  expect(givenAskFirst(ctx(), "평가지를 만들었습니다. 다음으로 무엇을 할까요?").summary).toContain("끝내세요");
  expect(givenAskFirst(ctx(), "어느 보드에 만들까요?")).toBeNull();
  expect(givenAskFirst(ctx({ slipTold: false }), "다음으로 무엇을 할까요?")).toBeNull();
});

test("앞에서 붙여 준 글을 기준만 바꿔 다시 채점하라는 말에 학교 활동을 찾지 않는다", async () => {
  const names = ["grade_responses"];
  const again = "기준을 바꿀게. 근거는 하나에 2점. 다시 채점해 줘.";
  expect(requiredReads({ message: again, toolNames: names, given: true })).toEqual([]);
  expect(requiredReads({ message: again, toolNames: names })).toHaveLength(1);
  expect(requiredReads({ message: "과학 퀴즈 활동 채점해 줘", toolNames: names, given: true })).toHaveLength(1);
  const ctx = { userMessage: again, givenMaterial: true, priorAnswer: "| 이름 | 점수 |\n|---|---|\n| 가온 | 3 |", turnFacts: {} };
  expect(await gradeResponses.propose(ctx, {})).toMatchObject({ summary: GRADE_AGAIN });
  expect(givenAskFirst(ctx).summary).toBe(GRADE_AGAIN);
});
