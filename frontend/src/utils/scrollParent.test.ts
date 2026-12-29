import { centerInScrollParent, findScrollParent } from "./scrollParent";

const rect = (top: number) => () => ({ top }) as DOMRect;
const build = (boxStyle: string) => {
  document.body.innerHTML = `<main style="overflow-y:auto"><div id="box" style="${boxStyle}"><p><i id="now"></i></p></div></main>`;
  const page = document.querySelector("main") as HTMLElement;
  const box = document.getElementById("box") as HTMLElement;
  const now = document.getElementById("now") as HTMLElement;
  page.scrollTo = jest.fn() as any;
  box.scrollTo = jest.fn() as any;
  return { page, box, now };
};

test("가장 가까운 스크롤 상자를 찾는다", () => {
  const { page, box, now } = build("overflow-y:auto");
  expect(findScrollParent(now)).toBe(box);
  expect(findScrollParent(box)).toBe(page);
});

test("가운데로 옮길 때 가까운 상자만 움직이고 바깥 화면은 그대로 둔다", () => {
  const { page, box, now } = build("overflow-y:auto");
  Object.defineProperty(box, "clientHeight", { value: 400 });
  box.scrollTop = 100;
  box.getBoundingClientRect = rect(200);
  now.getBoundingClientRect = rect(900);
  centerInScrollParent(now);
  expect(box.scrollTo).toHaveBeenCalledWith({ top: 600, behavior: "smooth" });
  expect(page.scrollTo).not.toHaveBeenCalled();
});

test("위쪽에 있는 것은 맨 위보다 더 올리지 않는다", () => {
  const { box, now } = build("overflow-y:auto");
  Object.defineProperty(box, "clientHeight", { value: 400 });
  box.getBoundingClientRect = rect(200);
  now.getBoundingClientRect = rect(250);
  centerInScrollParent(now);
  expect(box.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
});
