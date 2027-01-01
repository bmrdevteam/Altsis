/** 활동 만들기의 탭: 고른 탭을 화면 읽기가 알고, 화살표로 옮긴다. */
import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import BuilderTabBar, { TBuilderTab } from "./BuilderTabBar";

const Bar = ({ withOutput = true }) => {
  const [tab, setTab] = useState<TBuilderTab>("form");
  return <BuilderTabBar withOutput={withOutput} value={tab} onChange={setTab} />;
};
const tab = (name: string) => screen.getByRole("tab", { name });

test("고른 탭만 선택으로 읽히고 Tab 키로 한 번에 지나간다", () => {
  render(<Bar />);
  expect(screen.getAllByRole("tab").map((one) => one.textContent)).toEqual(["양식", "출력 양식", "설정"]);
  fireEvent.click(tab("설정"));
  expect(tab("설정")).toHaveAttribute("aria-selected", "true");
  expect(tab("양식")).toHaveAttribute("aria-selected", "false");
  expect(tab("양식")).toHaveAttribute("tabindex", "-1");
});

test("출력 양식을 켜지 않은 활동에는 그 탭이 없다", () => {
  render(<Bar withOutput={false} />);
  expect(screen.getAllByRole("tab").map((one) => one.textContent)).toEqual(["양식", "설정"]);
});

test("화살표는 초점을 옮기고 끝에서 처음으로 돈다", () => {
  render(<Bar />);
  tab("양식").focus();
  fireEvent.keyDown(tab("양식"), { key: "ArrowRight" });
  expect(tab("출력 양식")).toHaveFocus();
  expect(tab("양식")).toHaveAttribute("aria-selected", "true");
  fireEvent.keyDown(tab("출력 양식"), { key: "End" });
  fireEvent.keyDown(tab("설정"), { key: "ArrowRight" });
  expect(tab("양식")).toHaveFocus();
});
