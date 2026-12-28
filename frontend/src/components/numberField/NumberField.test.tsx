import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import NumberField from "./NumberField";

const Cell = ({ start, spy }: { start: unknown; spy: (value: number | "") => void }) => {
  const [value, setValue] = useState(start);
  return (
    <NumberField
      value={value}
      ariaLabel="점수"
      onChange={(next) => {
        spy(next);
        setValue(next);
      }}
    />
  );
};

const type = (text: string) =>
  fireEvent.change(screen.getByLabelText("점수"), { target: { value: text } });
const shown = () => (screen.getByLabelText("점수") as HTMLInputElement).value;

describe("NumberField", () => {
  test.each([
    [undefined, ""],
    [null, ""],
    [NaN, ""],
    ["", ""],
    [0, "0"],
    ["0", "0"],
    [85, "85"],
    ["7.5", "7.5"],
  ])("%p은(는) %p로 보인다", (start, text) => {
    render(<Cell start={start} spy={jest.fn()} />);
    expect(shown()).toBe(text);
  });

  test("지우면 0으로 돌아오지 않고 빈 값이 된다", () => {
    const spy = jest.fn();
    render(<Cell start={0} spy={spy} />);
    type("");
    expect(shown()).toBe("");
    expect(spy).toHaveBeenLastCalledWith("");
    type("85");
    expect(shown()).toBe("85");
    expect(spy).toHaveBeenLastCalledWith(85);
  });

  test("소수점을 찍는 동안 글이 그대로 있고, 나가면 숫자로 정리된다", () => {
    const spy = jest.fn();
    render(<Cell start="" spy={spy} />);
    type("7.");
    expect(shown()).toBe("7.");
    expect(spy).toHaveBeenLastCalledWith(7);
    fireEvent.blur(screen.getByLabelText("점수"));
    expect(shown()).toBe("7");
  });

  test("숫자가 아닌 글은 받지 않는다", () => {
    const spy = jest.fn();
    render(<Cell start={3} spy={spy} />);
    type("3점");
    expect(shown()).toBe("3");
    expect(spy).not.toHaveBeenCalled();
  });
});
