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
