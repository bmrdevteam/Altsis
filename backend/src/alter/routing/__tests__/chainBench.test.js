import { ownTitleOf, unmarkDoc } from "../../core/draftEdit.js";
import writeDocument from "../../tools/defs/writeDocument.tool.js";
import { perWhomNote } from "../rules/perWhom.js";

// 2026-12-28 전체 다시 재기(full3)와 #2847 47·48묶음에서 나온 0점의 원인.
describe("고친 본문의 이름", () => {
  const prior = { title: "이차함수의 활용 활동지 및 형성평가", content: "## 활동 1\n그래프를 그려 봅시다.\n\n## 형성평가\n1. 꼭짓점은?" };
  const content = "# 이차함수의 활용 활동지 및 형성평가\n\n## 활동 1\n그래프를 그려 봅시다.\n\n## 형성평가\n1. 축은?";

  test("활동지를 고친 본문이 앞선 수업안의 이름으로 오면 활동지의 이름을 쓴다", async () => {
    expect(ownTitleOf({ title: "이차함수의 활용", content }, prior)).toBe(prior.title);
    const out = await writeDocument.handler({ message: "1번 문항을 바꿔 줘. 기존 문서에 반영해 줘.", priorDoc: prior, turnFacts: {} }, { title: "이차함수의 활용", content });
    expect(out.draft.title).toBe(prior.title);
  });

  test("대괄호로 시작하는 제목은 줄이지 않고, 기록 머리 줄만 벗긴다", () => {
    const title = "[시험] 2027학년도 2학기 중1 사회 「기후와 생활」 활동지 및 형성평가";
    expect(unmarkDoc({ title, content: "본문" }).title).toBe(title);
    expect(unmarkDoc({ title: "[작성한 문서「기후와 생활」. 버튼", content: "본문" }).title).toBe("기후와 생활");
  });

  test("이름을 바꾼 것과 새 문서는 그대로 둔다", () => {
    expect(ownTitleOf({ title: "이차함수 놀이", content: content.replace(/^#.*$/m, "# 이차함수 놀이") }, prior)).toBe("");
    expect(ownTitleOf({ title: "가정통신문", content: "# 가정통신문\n안녕하십니까" }, prior)).toBe("");
    expect(ownTitleOf({ title: "이차함수의 활용", content }, null)).toBe("");
  });
});

describe("무엇마다의 수인지", () => {
  test("이번 메모에 적힌 기준도 회의록을 쓰기 전에 알린다", () => {
    const message = "학부모회 회의 메모야. 회의록으로.\n처음엔 한 집에 10권까지 → 자리가 좁아 5권으로 확정";
    expect(perWhomNote({ message, sources: [message] })).toContain("「한 집에 10권」");
    expect(perWhomNote({ message: "고마워", sources: [message] })).toBe("");
  });
});
