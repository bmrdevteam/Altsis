import leavesFieldCard from "./leavesFieldCard";

const at = (id: string) => document.getElementById(id);

beforeEach(() => {
  document.body.innerHTML = `
    <div id="root">
      <p id="page"></p>
      <div data-field-card><p id="card"></p></div>
      <div data-editor-popup><p id="popup"></p></div>
    </div>
    <div data-alter-skip><button id="alter"></button></div>
    <div><button id="sheetMenu"></button></div>`;
});

test("화면의 다른 곳을 누르면 항목을 떠난다", () => {
  expect(leavesFieldCard(at("page"))).toBe(true);
});

test.each(["card", "popup"])("항목에 딸린 것(%s)을 누르면 떠나지 않는다", (id) => {
  expect(leavesFieldCard(at(id))).toBe(false);
});

test.each(["alter", "sheetMenu"])("화면 위에 뜬 층(%s)을 누르면 떠나지 않는다", (id) => {
  expect(leavesFieldCard(at(id))).toBe(false);
});
