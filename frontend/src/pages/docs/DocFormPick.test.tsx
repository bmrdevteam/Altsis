import { render, screen } from "@testing-library/react";
import DocFormPick from "./DocFormPick";

const forms = [{ _id: "a", title: "성적표" }, { _id: "b", title: "재학 증명서", kept: true }];

it("보관한 양식인지는 교직원에게만 적는다", () => {
  const draw = (markKept: boolean) => <DocFormPick forms={forms} markKept={markKept} selected="b" onSelect={() => {}} />;
  const { rerender } = render(draw(true));
  expect(screen.getByRole("group")).toHaveTextContent("재학 증명서 (보관)");
  rerender(draw(false));
  expect(screen.getByRole("group")).toHaveTextContent("재학 증명서");
  expect(screen.queryByText(/보관/)).toBeNull();
});
