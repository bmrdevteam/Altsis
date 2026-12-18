import { placeMenu } from "./AnswerMenu";

describe("답 메뉴 자리", () => {
  const view = { w: 400, h: 800 };
  const size = { w: 240, h: 200 };
  it("누른 자리 바로 아래에 띄운다", () => {
    expect(placeMenu({ x: 20, y: 100 }, size, view)).toEqual({ left: 20, top: 108 });
  });
  it("오른쪽으로 넘치면 화면 안으로 당긴다", () => {
    expect(placeMenu({ x: 300, y: 100 }, size, view).left).toBe(400 - 240 - 8);
    expect(placeMenu({ x: -50, y: 100 }, size, view).left).toBe(8);
  });
  it("아래가 모자라면 누른 자리 위로 띄운다", () => {
    expect(placeMenu({ x: 20, y: 700 }, size, view).top).toBe(700 - 200 - 8);
  });
});
