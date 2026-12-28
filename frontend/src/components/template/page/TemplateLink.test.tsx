/** 공유한 주소로 오면 그 템플릿이 열리고, 닫으면 주소의 다른 부분은 그대로 남는다. */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import TemplateLink from "./TemplateLink";
import { templatePath } from "./templateLink";

jest.mock("hooks/useAppNavigate", () => ({ useAppNavigate: () => jest.requireActual("react-router-dom").useNavigate() }));
jest.mock("./TemplatePage", () => ({ __esModule: true, default: ({ templateId, onClose }: any) => <button onClick={onClose}>{templateId}</button> }));

const Where = () => {
  const { pathname, search, hash } = useLocation();
  return <output>{`${pathname}${search}${hash}`}</output>;
};
const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <TemplateLink />
      <Where />
    </MemoryRouter>,
  );

test("주소의 템플릿을 열고, 닫으면 그 칸만 주소에서 뺀다", async () => {
  open(`${templatePath("t1")}&view=table#boards`);
  fireEvent.click(await screen.findByRole("button", { name: "t1" }));
  await waitFor(() => expect(screen.queryByRole("button")).toBeNull());
  expect(screen.getByRole("status")).toHaveTextContent("/boards?view=table#boards");
});

test("템플릿 주소가 아니면 아무것도 열지 않는다", () => {
  open("/boards");
  expect(screen.queryByRole("button")).toBeNull();
});
