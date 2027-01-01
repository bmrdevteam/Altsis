import { fireEvent, render, screen } from "@testing-library/react";
import { createDefaultChartData } from "../functions/chartData";
import ChartView from "./ChartView";
import { tooltipCenter } from "./ChartTooltip";

const data = {
  categories: ["국어", "수학"],
  series: [{ field: "점수", label: "점수", values: [80, 95] }],
};
const config = { ...createDefaultChartData(), categoryField: "과목", series: [{ field: "점수" }] };

test("숨은 숫자 표는 크기가 정해진 칸 안에 두고, 보이는 표는 감싸지 않는다", () => {
  const { container, rerender } = render(<ChartView data={data} config={config} />);
  const hidden = screen.getByRole("table").parentElement;
  expect(hidden?.className).toMatch(/chart_sr_only/);
  rerender(<ChartView data={data} config={{ ...config, showTable: true }} />);
  expect(screen.getByRole("table")).toHaveTextContent("국어80수학95");
  expect(container.querySelector('[class*="chart_sr_only"]')).toBeNull();
});

test("막대에 마우스를 올리면 그 값을 보인다", () => {
  const { container } = render(<ChartView data={data} config={config} />);
  const bars = container.querySelectorAll("svg path");
  fireEvent.mouseEnter(bars[1]);
  expect(container.querySelector('[class*="chart_tooltip"]')).toHaveTextContent("수학점수95");
  fireEvent.mouseLeave(bars[1]);
  expect(container.querySelector('[class*="chart_tooltip"]')).toBeNull();
});

test("설명 상자는 그래프 안에 머문다", () => {
  expect(tooltipCenter(150, 100, 300)).toBe(150);
  expect(tooltipCenter(10, 100, 300)).toBe(50);
  expect(tooltipCenter(295, 100, 300)).toBe(250);
  expect(tooltipCenter(10, 400, 300)).toBe(150);
});
