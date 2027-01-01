/** 하나만 고르는 단추 줄: 고른 것이 눌린 상태로 읽히고, 막은 것은 고를 수 없다. */
import { fireEvent, render, screen } from "@testing-library/react";
import { Segmented } from "./Panel";

test("고른 것이 눌린 상태로 읽히고 막은 것은 고를 수 없다", () => {
  const onChange = jest.fn();
  render(
    <Segmented
      label="학기"
      value="school"
      options={[{ value: "school", label: "학기 구분 없음" }, { value: "season", label: "이번 학기만", disabled: true }]}
      onChange={onChange}
    />,
  );
  expect(screen.getByRole("group", { name: "학기" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "학기 구분 없음" })).toHaveAttribute("aria-pressed", "true");
  const season = screen.getByRole("button", { name: "이번 학기만" });
  expect(season).toHaveAttribute("aria-pressed", "false");
  fireEvent.click(season);
  expect(onChange).not.toHaveBeenCalled();
});
