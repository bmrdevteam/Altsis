import { alreadyTableNote, openTable, openTableNote } from "../openTable.js";

const answer = "문항표입니다.\n\n| 영역 | **쉬움** | 어려움 |\n|---|---|---|\n| 힘 | 1번 | 2번 |\n| 빛 | 3번 | 4번 |\n\n바꿀 칸을 말씀해 주세요.";
const history = [{ role: "user", content: "문항표 짜 줘" }, { role: "assistant", content: answer }];

test("앞 답의 표에서 열 이름과 행 수를 읽어 남길 것을 알린다", () => {
  expect(openTable(history)).toEqual({ columns: ["영역", "쉬움", "어려움"], rows: 2, names: ["힘", "빛"] });
  expect(openTableNote(history)).toContain("영역 · 쉬움 · 어려움");
});

test("표가 없거나 마지막 답이 아니면 없다", () => {
  expect(openTable([])).toBeNull();
  expect(openTableNote([...history, { role: "assistant", content: "네, 알겠습니다." }])).toBe("");
});

test("「이걸로」 새 글을 쓰라면 앞 표의 줄을 모두 다루게 한다", () => {
  expect(openTableNote(history, "힘은 어려움을 빼자. 이걸로 안내문 써 줘")).toContain("앞 표 전체(힘, 빛)");
  expect(openTableNote(history, "힘은 어려움을 빼자")).not.toContain("전체");
});

test("이미 표인 항목을 표로 바꿔 달라면 그대로 두게 알린다(2026-12-29 ch-08b)", () => {
  const doc = "# 회의록\n## 안건\n- 그네 철거\n## 3. 할 일\n\n| 할 일 | 담당 | 기한 |\n|---|---|---|\n| 업체 부르기 | 도담 | 2월 19일 |";
  expect(alreadyTableNote("할 일만 담당·기한 표로 바꿔 줘. 나머지 글은 그대로 두고.", doc)).toContain("열: 할 일 · 담당 · 기한");
  expect(alreadyTableNote("안건만 표로 바꿔 줘", doc)).toBe("");
  expect(alreadyTableNote("할 일을 줄여 줘", doc)).toBe("");
});
