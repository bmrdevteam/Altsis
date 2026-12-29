import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import DailyColumns, { labelledDays } from "./DailyColumns";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const days = Array.from({ length: 30 }, (_, i) => {
  const date = `2026-12-${String(i + 1).padStart(2, "0")}`;
  const value = i === 1 ? 73600 : 1000 + i;
  return { date, value, text: `12/${i + 1}: ${value.toLocaleString("en")}` };
});

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(<DailyColumns days={days} label="일별 요청" />));
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const shown = () => container.querySelector("p")?.textContent;
const columns = () => [...container.querySelectorAll("button")];

test("처음에는 가장 많은 날의 수를 줄이지 않고 적는다", () => {
  expect(shown()).toBe("12/2: 73,600");
});

test("누른 날의 수로 바뀌고, 그 막대만 눌린 것으로 표시된다", () => {
  act(() => columns()[9].click());
  expect(shown()).toBe("12/10: 1,009");
  expect(columns().filter((column) => column.getAttribute("aria-pressed") === "true")).toEqual([columns()[9]]);
});

test("날짜는 첫날과 마지막 날을 넣어 몇 개만 적는다", () => {
  expect(labelledDays(30)).toEqual([0, 7, 15, 22, 29]);
  expect(labelledDays(7)).toEqual([0, 2, 3, 5, 6]);
  expect(labelledDays(3)).toEqual([0, 1, 2]);
  expect(labelledDays(0)).toEqual([]);
});
