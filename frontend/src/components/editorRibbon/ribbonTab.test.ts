import { HOME, meetContext, pickTab } from "./ribbonTab";

test("표에 들어가면 표 탭이 열리고, 나오면 쓰던 탭으로 돌아온다", () => {
  const inserting = pickTab(HOME, "insert");
  const inTable = meetContext(inserting, "table");
  expect(inTable.tab).toBe("table");
  expect(meetContext(inTable, null).tab).toBe("insert");
});

test("표 안에서 다른 탭을 고르면 표를 벗어날 때까지, 벗어난 뒤에도 그 탭이다", () => {
  const picked = pickTab(meetContext(HOME, "table"), "home");
  expect(meetContext(picked, "table")).toBe(picked);
  expect(meetContext(picked, null).tab).toBe("home");
});

test("표 안의 이미지를 고르면 이미지 탭으로 옮긴다", () => {
  expect(meetContext(meetContext(HOME, "table"), "image").tab).toBe("image");
});

test("글 상자는 탭만 생기고 열지 않는다. 눌러 연 뒤 벗어나면 앞 탭이다", () => {
  const text = meetContext(HOME, "shape", false);
  expect(text.tab).toBe("home");
  expect(meetContext(pickTab(text, "shape"), null).tab).toBe("home");
});
