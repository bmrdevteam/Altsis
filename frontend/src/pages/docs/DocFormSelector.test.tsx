import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import DocFormSelector from "./DocFormSelector";

const forms = ["성적표", "재학증명서", "통지표"].map((title, i) => ({ _id: `f${i}`, title }));
const onChange = jest.fn();
const Screen = () => {
  const [ids, setIds] = useState<string[]>([]);
  return (
    <DocFormSelector
      forms={forms}
      selectedIds={ids}
      onSelectionChange={(next) => {
        onChange(next);
        setIds(next);
      }}
      setState={() => {}}
    />
  );
};
const box = (name: string) => screen.getByRole("checkbox", { name });

test("추리지 않았으면 모두 켜진 것으로 보이고, 끈 것만 빠진다", () => {
  render(<Screen />);
  expect(screen.getByText("3개 중 3개 표시")).toBeInTheDocument();
  for (const { title } of forms) expect(box(title)).toBeChecked();
  expect(screen.getByRole("button", { name: "모두 표시" })).toBeDisabled();

  fireEvent.click(box("성적표"));
  expect(onChange).toHaveBeenLastCalledWith(["f1", "f2"]);
  expect(screen.getByText("3개 중 2개 표시")).toBeInTheDocument();

  fireEvent.click(box("통지표"));
  expect(box("재학증명서")).toBeDisabled(); // 하나도 없는 목록은 없다

  fireEvent.click(screen.getByRole("button", { name: "모두 표시" }));
  expect(onChange).toHaveBeenLastCalledWith([]);
  expect(box("성적표")).toBeChecked();
});
