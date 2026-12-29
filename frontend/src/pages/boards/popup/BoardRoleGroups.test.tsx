import { fireEvent, render, screen } from "@testing-library/react";
import "i18n";
import BoardRoleGroups from "./BoardRoleGroups";

test("켜진 역할만 보이고, 누르면 그 역할을 뺀다", () => {
  const onRemove = jest.fn();
  render(<BoardRoleGroups groups={{ manager: false, teacher: true, student: false, parent: true }} onRemove={onRemove} />);
  expect(screen.getAllByRole("listitem")).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "교사 전체 빼기" }));
  expect(onRemove).toHaveBeenCalledWith("teacher");
});

test("역할로 연 것이 없으면 아무것도 그리지 않는다", () => {
  const { container } = render(<BoardRoleGroups groups={{ manager: false, teacher: false, student: false }} onRemove={jest.fn()} />);
  expect(container).toBeEmptyDOMElement();
});
