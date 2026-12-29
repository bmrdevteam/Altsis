/** 학교 관리의 「추가」 메뉴: 빈 학교로 새로 만들거나, 템플릿 창에서 고른 양식 세트로 시작한다. */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Schools from "./Index";

const PACK = { _id: "p1", kind: "pack", title: "프로젝트 학교 방식", version: 1, academyId: "ac", scope: "global" };
const PAYLOAD = { formArchive: [{ label: "학적 등록" }], formEvaluation: [], forms: [] };
const mockTemplateAPI = {
  RTemplates: jest.fn(),
  RTemplate: jest.fn(),
};
jest.mock("hooks/useTemplateAPI", () => ({ __esModule: true, default: () => mockTemplateAPI }));
jest.mock("hooks/useAPIv2", () => ({ __esModule: true, default: () => ({ SchoolAPI: { RSchools: async () => ({ schools: [] }) } }), ALERT_ERROR: jest.fn() }));
jest.mock("hooks/useAppNavigate", () => ({ useAppNavigate: () => jest.fn() }));
jest.mock("hooks/useAppPrefix", () => ({ useAppPrefix: () => "" }));
jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentUser: { _id: "me", auth: "admin", academyId: "ac", schools: [] }, currentSchool: { _id: "s1" } }) }));
jest.mock("contexts/themeContext", () => ({ useTheme: () => ({ designStyle: "modern" }) }));
jest.mock("pages/admin/AcademyMenu", () => ({ __esModule: true, default: ({ children }: any) => <div>{children}</div> }));

beforeEach(() => {
  mockTemplateAPI.RTemplates.mockResolvedValue({ templates: [PACK] });
  mockTemplateAPI.RTemplate.mockResolvedValue({ template: { ...PACK, payload: PAYLOAD } });
});

const start = async (item: string) => {
  render(
    <MemoryRouter>
      <Schools />
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "추가" }));
  fireEvent.click(screen.getByRole("menuitem", { name: item }));
};

test("메뉴는 새로 만들기와 템플릿이고, 새로 만들기는 시작 양식을 묻지 않는다", async () => {
  await start("새로 만들기");
  expect(document.body).toHaveTextContent("학교 ID");
  expect(screen.queryByText("시작 양식")).toBeNull();
  expect(mockTemplateAPI.RTemplates).not.toHaveBeenCalled();
});

test("「템플릿」은 양식 세트가 먼저 보이고, 고르면 그 양식 세트로 시작하는 추가 창이 열린다", async () => {
  await start("템플릿");
  const kinds = await screen.findByRole("group", { name: "종류" });
  expect(within(kinds).getByRole("button", { name: "양식 세트" })).toHaveAttribute("aria-pressed", "true");
  await waitFor(() => expect(screen.getByRole("button", { name: "적용" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "적용" }));
  expect(await screen.findByText("시작 양식")).toBeInTheDocument();
  expect(screen.queryByRole("group", { name: "종류" })).toBeNull();
  expect(await screen.findByLabelText("학년도")).toBeInTheDocument();
  expect(document.body).toHaveTextContent("프로젝트 학교 방식");
});
