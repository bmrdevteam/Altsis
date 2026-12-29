/**
 * 채점 점수 칸: 친 값을 말없이 다른 점수로 바꾸지 않고, 만점을 넘으면 그 칸에서 알린다(#2612).
 */
import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import FieldAssessmentInline, { TGradeDraft } from "./FieldAssessmentInline";

const field: any = {
  _id: "q1",
  label: "감상",
  type: "textarea",
  gradingMethod: "manual_score",
  points: 10,
};
let draft: TGradeDraft;
const Page = () => {
  const [value, setValue] = useState<TGradeDraft>({ byField: {}, final: {} });
  draft = value;
  return (
    <FieldAssessmentInline
      field={field}
      form={{ fields: [field] } as any}
      canManage
      gradeDraft={value}
      setGradeDraft={setValue}
      assessment={{}}
    />
  );
};

test("만점 10점 칸에 15를 치면 15가 그대로 남고 알린다", async () => {
  render(<Page />);
  const input = screen.getByRole("spinbutton");
  await userEvent.type(input, "15");
  expect(input).toHaveValue(15);
  expect(draft.byField.q1.score).toBe(15);
  expect(screen.getByRole("alert")).toHaveTextContent(
    "0~10점만 넣을 수 있습니다.",
  );
  expect(input).toHaveAttribute("aria-invalid", "true");
});

test("만점·소수·빈 칸은 알리지 않는다", async () => {
  render(<Page />);
  const input = screen.getByRole("spinbutton");
  for (const typed of ["10", "7.5", "0"]) {
    await userEvent.clear(input);
    await userEvent.type(input, typed);
    expect(draft.byField.q1.score).toBe(Number(typed));
    expect(screen.queryByRole("alert")).toBeNull();
  }
  await userEvent.clear(input);
  expect(draft.byField.q1.score).toBeUndefined();
  expect(screen.queryByRole("alert")).toBeNull();
});

test("숫자가 아닌 글은 지운 점수로 보지 않고 알린다", () => {
  render(<Page />);
  const input = screen.getByRole("spinbutton") as HTMLInputElement;
  fireEvent.change(input, { target: { value: "5" } });
  // 브라우저는 「1e」처럼 숫자가 덜 된 글을 value "" + badInput으로 알린다
  Object.defineProperty(input, "validity", { value: { badInput: true } });
  fireEvent.change(input, { target: { value: "" } });
  expect(draft.byField.q1.score).toBeNaN();
  expect(screen.getByRole("alert")).toBeInTheDocument();
});

test("접어도 알림은 보인다", async () => {
  render(<Page />);
  await userEvent.type(screen.getByRole("spinbutton"), "15");
  await userEvent.click(screen.getByRole("button"));
  expect(screen.getByRole("alert")).toBeInTheDocument();
});
