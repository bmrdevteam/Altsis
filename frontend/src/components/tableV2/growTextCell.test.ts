import { growTextCell } from "./growTextCell";

const sized = (el: Element, sizes: Record<string, number>) =>
  Object.entries(sizes).forEach(([name, value]) => Object.defineProperty(el, name, { configurable: true, value }));

/** 상자 너비와 칸 너비를 정한 표. 줄 끝에 80px 저장 칸이 하나 있다 */
const widthAfterPress = (box: number, cell: number) => {
  document.body.innerHTML = "<div><table><tbody><tr><td><textarea></textarea></td><td>저장</td></tr></tbody></table></div>";
  const input = document.querySelector("textarea")!;
  sized(document.querySelector("div")!, { clientWidth: box });
  sized(document.querySelectorAll("td")[1], { offsetWidth: 80 });
  sized(input, { offsetWidth: cell, scrollHeight: 90 });
  growTextCell(input, 1);
  expect(input.style.height).toBe("90px");
  return input.style.width;
};

test("넓은 화면에서는 300px까지 넓힌다", () => {
  expect(widthAfterPress(1000, 120)).toBe("300px");
  expect(widthAfterPress(1000, 500)).toBe("100%");
});

test("좁은 화면에서는 저장 칸을 뺀 보이는 폭까지만 넓힌다", () => {
  expect(widthAfterPress(320, 120)).toBe("240px");
});
