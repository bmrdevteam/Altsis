import { fireEvent, render, screen } from "@testing-library/react";
import Select from "./Select";

describe("Select 펼친 목록(#2531)", () => {
  test("목록은 칸이 든 상자 밖(body)에 뜨고, 고르면 바뀐 값을 알린다", () => {
    const onChange = jest.fn();
    const { container } = render(
      <div style={{ overflow: "hidden", height: 40 }}>
        <Select options={[{ text: "가", value: "a" }, { text: "나", value: "b" }]} onChange={onChange} />
      </div>,
    );
    fireEvent.click(screen.getByText("가"));
    const option = screen.getByText("나");
    expect(container.contains(option)).toBe(false); // 상자 안이 아니라 body
    fireEvent.mouseDown(option); // 목록 안 누름은 바깥 누름이 아니다
    fireEvent.click(option);
    expect(onChange).toHaveBeenCalledWith("b");
    expect(screen.queryAllByText("나")).toHaveLength(1); // 닫히고 고른 값만 남음
  });
});

describe("Select 키보드와 이름", () => {
  const OPTIONS = ["일", "주", "월"].map((text) => ({ text, value: text }));

  test("Enter로 펴고 화살표로 옮겨 고르면 닫힌다", () => {
    const onChange = jest.fn();
    render(<Select ariaLabel="보기" options={OPTIONS} defaultSelectedValue="주" onChange={onChange} />);
    const trigger = screen.getByRole("button", { name: "보기: 주" });
    fireEvent.keyDown(trigger, { key: "Enter" });
    expect(screen.getByRole("option", { name: "주" })).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    expect(trigger).toHaveAttribute("aria-activedescendant", screen.getByRole("option", { name: "월" }).id);
    fireEvent.keyDown(trigger, { key: " " });
    expect(onChange).toHaveBeenCalledWith("월");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  test("이름을 주지 않은 칸은 펴도 고른 글만 한 번 읽힌다", () => {
    render(<Select options={OPTIONS} />);
    const trigger = screen.getByRole("button", { name: "일" });
    fireEvent.click(trigger);
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "일" })).toBe(trigger);
  });

  test("펴진 목록의 Esc는 목록만 닫고, 보이는 이름이 칸의 이름이 된다", () => {
    render(<Select label="반복" options={OPTIONS} />);
    const trigger = screen.getByRole("button", { name: "반복 일" });
    fireEvent.click(trigger);
    expect(fireEvent.keyDown(trigger, { key: "Escape" })).toBe(false);
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(fireEvent.keyDown(trigger, { key: "Escape" })).toBe(true); // 닫혀 있으면 창이 받는다
  });
});
