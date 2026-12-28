import { openTable, openTableNote } from "../openTable.js";

const answer = "문항표입니다.\n\n| 영역 | **쉬움** | 어려움 |\n|---|---|---|\n| 힘 | 1번 | 2번 |\n| 빛 | 3번 | 4번 |\n\n바꿀 칸을 말씀해 주세요.";
const history = [{ role: "user", content: "문항표 짜 줘" }, { role: "assistant", content: answer }];

test("앞 답의 표에서 열 이름과 행 수를 읽어 남길 것을 알린다", () => {
  expect(openTable(history)).toEqual({ columns: ["영역", "쉬움", "어려움"], rows: 2 });
  expect(openTableNote(history)).toContain("영역 · 쉬움 · 어려움");
});

test("표가 없거나 마지막 답이 아니면 없다", () => {
  expect(openTable([])).toBeNull();
  expect(openTableNote([...history, { role: "assistant", content: "네, 알겠습니다." }])).toBe("");
});
