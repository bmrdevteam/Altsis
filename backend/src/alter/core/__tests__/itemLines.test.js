import { spaceItems } from "../itemLines.js";

test("가. 나. 다. 항목은 줄마다 떨어뜨린다", () => {
  expect(spaceItems("2. 요청합니다.\n  가. 일시: 2. 4.\n  나. 장소: 소극장\n\n  다. 인원: 28명")).toBe(
    "2. 요청합니다.\n\n  가. 일시: 2. 4.\n\n  나. 장소: 소극장\n\n  다. 인원: 28명"
  );
});

test("항목 아래 깊게 들여 쓴 1)은 코드 상자가 되지 않게 당긴다", () => {
  expect(spaceItems("  가. 부탁\n\n    1) 소극장\n    2) 조명")).toBe("  가. 부탁\n\n   1) 소극장\n   2) 조명");
});

test("차례가 아닌 글자, 코드, 항목이 없는 글은 그대로 둔다", () => {
  for (const text of ["앞줄\n다. 그래서 끝났다", "```\n가. x\n나. y\n```", "    1) 깊은 줄", "가나다\n가을. 이다", ""]) expect(spaceItems(text)).toBe(text);
});
