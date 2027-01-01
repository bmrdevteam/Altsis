import { fireEvent, render, screen } from "@testing-library/react";
import Autofill from "./Autofill";

const OPTIONS = ["가온", "나래"].map((text) => ({ text, value: text }));
const box = () => screen.getByRole("textbox") as HTMLInputElement;
const pick = (name: string) => {
  fireEvent.focus(box());
  fireEvent.mouseDown(screen.getByText(name));
};

test("고른 뒤 다른 글을 쓰다 칸을 떠나면, 보이는 글이 고른 값과 같다", () => {
  const onChange = jest.fn();
  render(<Autofill options={OPTIONS} onChange={onChange} />);
  pick("가온");
  fireEvent.focus(box());
  fireEvent.change(box(), { target: { value: "모르는 사람" } });
  fireEvent.mouseDown(document.body);
  expect(box().value).toBe("가온");
  expect(onChange).toHaveBeenCalledTimes(1);
});

test("onClear가 있으면 다른 글을 쓰는 순간 고른 값을 버린다", () => {
  const onClear = jest.fn();
  render(<Autofill options={OPTIONS} onClear={onClear} />);
  pick("가온");
  fireEvent.focus(box());
  fireEvent.change(box(), { target: { value: "모르는" } });
  expect(onClear).toHaveBeenCalled();
  fireEvent.mouseDown(document.body);
  expect(box().value).toBe("");
});

test("보이는 이름이 칸의 이름이다", () => {
  render(
    <>
      <Autofill label="담임 선생님" options={[]} />
      <Autofill label="부담임 선생님" options={[]} />
    </>
  );
  expect(screen.getByRole("textbox", { name: "담임 선생님" })).not.toBe(screen.getByRole("textbox", { name: "부담임 선생님" }));
});
