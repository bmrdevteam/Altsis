import { evenTableRules } from "../tableRule.js";

const table = (rule) => `| 항목 | 1회 | 모둠당 | 전체 |\n${rule}\n| 염산 | 15 | 30 | 210 |`;

test("머리보다 모자라거나 남는 구분 줄을 머리에 맞춘다", () => {
  expect(evenTableRules(table("|---|:---:|---|"))).toBe(table("| --- | :---: | --- | --- |"));
  expect(evenTableRules(table("|---|---|---|---|---|"))).toBe(table("| --- | --- | --- | --- |"));
});

test("맞는 표, 다음 줄도 다른 표, 코드 칸, 표가 아닌 글은 그대로 둔다", () => {
  for (const text of [table("|---|---|---|---|"), "| 가 | 나 | 다 |\n|---|---|\n| 1 | 2 |", `\`\`\`\n${table("|---|---|")}\n\`\`\``, "가격은 3|4\n--\n끝"]) {
    expect(evenTableRules(text)).toBe(text);
  }
});
