/**
 * 꾸러미를 적용한 결과(#2798): 요약과 갈래마다의 줄.
 */
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { TPackPlan } from "types/template";
import PackResult from "./PackResult";

let container: HTMLDivElement;
let root: Root;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const render = (result: TPackPlan) =>
  act(() => {
    root.render(<PackResult result={result} />);
  });
const base = { school: { _id: "s" }, season: { _id: "t" } };
const rows = () =>
  Array.from(container.querySelectorAll("li")).map((one) =>
    Array.from(one.children)
      .map((child) => child.textContent)
      .join(" | "),
  );

describe("꾸러미 결과", () => {
  it("들어간 것과 건너뛴 것을 갈래마다 보여 준다", () => {
    render({
      ...base,
      complete: true,
      items: [
        {
          part: "formArchive",
          name: "학적 등록",
          action: "add",
          status: "done",
        },
        {
          part: "formArchive",
          name: "인적 사항",
          action: "skip",
          reason: "exists",
          status: "skipped",
        },
        {
          part: "timetable",
          name: "주 4일 시간표",
          action: "add",
          status: "done",
        },
        {
          part: "seasonTimetable",
          name: "주 4일 시간표",
          action: "add",
          status: "done",
        },
      ],
    });
    expect(container.querySelector('[role="status"]')?.textContent).toBe(
      "들어간 것 3 · 건너뛴 것 1",
    );
    expect(
      Array.from(container.querySelectorAll("section")).map((one) =>
        one.getAttribute("aria-label"),
      ),
    ).toEqual(["기록 양식", "시간표"]);
    expect(rows()).toEqual([
      "학적 등록 | 넣음",
      "인적 사항 | 건너뜀 · 이미 있음",
      "주 4일 시간표 | 넣음",
      "학기에 지정: 주 4일 시간표 | 넣음",
    ]);
  });

  it("실패했으면 실패한 것과 남은 것을 알린다", () => {
    render({
      ...base,
      complete: false,
      failed: { part: "syllabus" },
      items: [
        {
          part: "formArchive",
          name: "학적 등록",
          action: "add",
          status: "done",
        },
        {
          part: "syllabus",
          name: "수업 계획서",
          action: "add",
          status: "failed",
        },
        { part: "print", name: "생활기록부", action: "add", status: "pending" },
      ],
    });
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      "들어간 것 1 · 건너뛴 것 0 · 실패 1 · 남은 것 1",
    );
    expect(rows()).toEqual([
      "학적 등록 | 넣음",
      "수업 계획서 | 실패",
      "생활기록부 | 남음",
    ]);
  });
});
