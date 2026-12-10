/* testing-library is not installed in this project, so this test renders
 * with react-dom directly and reads the DOM itself. */
/* eslint-disable testing-library/no-unnecessary-act, testing-library/no-container */
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import ParsedChartBlock from "./ParsedChartBlock";
import { createDefaultChartData } from "../../functions/chartData";
import { ChartBlockData, ChartType } from "../../types";

const dbData = {
  bmrhs: {
    evaluation: [
      { 학년도: "2025", 과목: "수학", "1학기/점수": "90", "2학기/점수": "85" },
      { 학년도: "2025", 과목: "국어", "1학기/점수": "70", "2학기/점수": "88" },
      { 학년도: "2025", 과목: "영어", "1학기/점수": "80", "2학기/점수": "A" },
    ],
  },
};

const block = (over: Partial<ChartBlockData>) => ({
  type: "chart",
  data: {
    ...createDefaultChartData(),
    source: "bmrhs//evaluation",
    categoryField: "과목",
    series: [{ field: "1학기/점수" }, { field: "2학기/점수", label: "2학기" }],
    ...over,
  },
});

// Tell React this is a test environment so act() works without warnings.
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

function render(ui: React.ReactElement) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(ui));
  return { container };
}

const texts = (container: HTMLElement, selector: string) =>
  Array.from(container.querySelectorAll(selector)).map((el) => el.textContent);

afterEach(() => {
  document.body.innerHTML = "";
});

describe("ParsedChartBlock", () => {
  it.each([
    "bar",
    "barHorizontal",
    "barStacked",
    "line",
    "area",
    "pie",
    "donut",
    "radar",
  ] as ChartType[])("draws a %s chart from the student's data", (chartType) => {
    const { container } = render(
      <ParsedChartBlock blockData={block({ chartType })} dbData={dbData} />
    );
    const svg = container.querySelector("svg[role=img]");
    expect(svg).not.toBeNull();
    expect(svg!.querySelectorAll("path").length).toBeGreaterThan(0);
  });

  it("lists the numbers in a table (visible when asked)", () => {
    const { container } = render(
      <ParsedChartBlock
        blockData={block({ showTable: true, unit: "점" })}
        dbData={dbData}
      />
    );
    expect(texts(container, "th")).toEqual(["과목", "1학기/점수", "2학기"]);
    expect(texts(container, "td")).toContain("90점");
    expect(texts(container, "td")).toContain("–"); // "A" is not a number
  });

  it("says so when the student has no matching data", () => {
    const { container } = render(
      <ParsedChartBlock
        blockData={block({ source: "bmrhs//archive//없음" })}
        dbData={dbData}
      />
    );
    expect(container.textContent).toContain("표시할 데이터가 없습니다.");
    expect(container.querySelector("svg")).toBeNull();
  });
});
