import { render, screen } from "@testing-library/react";
import MultiSelectField from "./MultiSelectField";

const show = (count: number) =>
  render(
    <MultiSelectField fieldId="q" options={Array.from({ length: count }, (_, i) => `보기${i + 1}`)} selected={[]} onChange={() => {}} />
  );

test("보기가 적으면 접지 않고 찾기 없이 다 보인다(#2651)", () => {
  show(5);
  expect(screen.getAllByRole("checkbox")).toHaveLength(5);
  expect(screen.queryByRole("searchbox")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
});

test("보기가 많으면 접어 둔다", () => {
  show(6);
  expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
  expect(screen.getByRole("button", { expanded: false })).toBeInTheDocument();
});
