import { canFree, homeStyles, isFree, leftOf, snapTo, startFree } from "./freeMove";

test("옮긴 거리는 칸에서 남는 너비의 몫으로 적는다", () => {
  expect(leftOf(330, 960, 300)).toBe("calc((100% - 300px) * 0.5)");
  expect(leftOf(48, 960, 960)).toBe("5%");
  expect(leftOf(0.2, 960, 300)).toBe("0px");
  expect(leftOf(40, 0, 300)).toBe("40px");
});

test("시작·가운데·끝이 줄에 가까우면 붙는다", () => {
  expect(snapTo(97, 50, [100, 300])).toEqual({ by: 3, line: 100 });
  expect(snapTo(248, 50, [100, 300])).toEqual({ by: 2, line: 300 });
  expect(snapTo(200, 50, [100, 300])).toEqual({ by: 0, line: null });
});

test("칸과 표·목록의 줄은 자유롭게 옮기지 않는다", () => {
  document.body.innerHTML = `<section><p>글</p><ul><li>하나</li></ul><table><tbody><tr><td>칸</td></tr></tbody></table></section>`;
  const able = (selector: string) => canFree(document.querySelector<HTMLElement>(selector)!);
  expect([able("p"), able("ul"), able("table")]).toEqual([true, true, true]);
  expect([able("section"), able("li"), able("td")]).toEqual([false, false, false]);
});

test("그만두면 전 모양으로, 놓으면 자리가 스타일로 남는다", () => {
  document.body.innerHTML = `<section><p style="color: red">글</p></section>`;
  const p = document.querySelector("p")!;
  startFree(p, { x: 0, y: 0 }, 1, jest.fn()).end(false);
  expect(p.getAttribute("style")).toBe("color: red;");
  expect(isFree(p)).toBe(false);
  // 움직이지 않고 놓으면 제자리다
  expect(startFree(p, { x: 0, y: 0 }, 1, jest.fn()).end(true)).toMatchObject({ position: null, left: null });
  expect(p.getAttribute("style")).toBe("color: red;");
  expect(homeStyles(null)).not.toHaveProperty("width");
});
