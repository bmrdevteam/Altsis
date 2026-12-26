import { fireEvent, render, screen } from "@testing-library/react";
import i18n from "i18n";
import SheetViewTabs from "./SheetViewTabs";

afterEach(async () => {
  await i18n.changeLanguage("ko");
});

describe("기록의 보기 전환", () => {
  test("켜진 보기를 표시하고, 다른 보기를 누를 때만 알린다", () => {
    const onChange = jest.fn();
    render(
      <SheetViewTabs modes={["table", "doc", "approval"]} value="doc" onChange={onChange} />
    );
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual([
      "시트",
      "문서",
      "결재",
    ]);
    const doc = screen.getByRole("button", { name: "문서" });
    expect(doc.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(doc);
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "결재" }));
    expect(onChange).toHaveBeenCalledWith("approval");
  });

  test("영어 화면에는 한국어가 섞이지 않는다", async () => {
    await i18n.changeLanguage("en");
    render(
      <SheetViewTabs
        modes={["table", "doc", "approval", "summary", "timetable", "aiChat"]}
        value="table"
        onChange={jest.fn()}
      />
    );
    expect(screen.getByRole("group").outerHTML).not.toMatch(/[가-힣]/);
  });
});
