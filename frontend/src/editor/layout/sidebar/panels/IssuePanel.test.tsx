import { fireEvent, render, screen } from "@testing-library/react";
import IssuePanel from "./IssuePanel";

const mockInsert = jest.fn();
const mockRead = jest.fn();
let mockManager = true;
jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentSchool: { school: "s", schoolId: "bmrhs" }, currentUser: {} }) }));
jest.mock("utils/schoolManager", () => ({ isSchoolManager: () => mockManager }));
jest.mock("hooks/useDocSettingAPI", () => ({ __esModule: true, default: () => ({ RDocSetting: mockRead }) }));
jest.mock("pages/docs/DocNumberPopup", () => ({ __esModule: true, default: () => <div>번호와 서명 창</div> }));
jest.mock("../../../functions/insertIssueField", () => ({ insertIssueField: (location: string) => mockInsert(location) }));

beforeEach(() => {
  mockInsert.mockReset();
  mockManager = true;
  mockRead.mockResolvedValue({
    rule: { format: "{year}-{no}", digits: 0, startMonth: 1 },
    next: { "1": { year: 2024, seq: 206 } },
    signs: [{ label: "직인", height: 18, url: "u" }],
  });
});

it("누른 발급 정보를 넣는다", async () => {
  render(<IssuePanel />);
  fireEvent.click(await screen.findByRole("button", { name: "문서번호 2024-206" }));
  fireEvent.click(screen.getByRole("button", { name: "월" }));
  fireEvent.click(screen.getByRole("button", { name: "서명: 직인" }));
  expect(mockInsert.mock.calls.flat()).toEqual(["bmrhs//issue//no", "bmrhs//issue//month", "bmrhs//issue//sign//직인"]);
  fireEvent.click(screen.getByRole("button", { name: "번호와 서명" }));
  expect(screen.getByText("번호와 서명 창")).toBeInTheDocument();
});

it("학생 정보를 넣는다", async () => {
  render(<IssuePanel />);
  await screen.findByRole("button", { name: "문서번호 2024-206" });
  fireEvent.click(screen.getByRole("button", { name: "이름" }));
  fireEvent.click(screen.getByRole("button", { name: "담임" }));
  expect(mockInsert.mock.calls.flat()).toEqual(["bmrhs//student//name", "bmrhs//student//teacher"]);
});

it("학교 관리자가 아니면 설정 단추 없이 날짜와 번호만 넣는다", async () => {
  mockManager = false;
  mockRead.mockRejectedValue(new Error("403"));
  render(<IssuePanel />);
  await screen.findByRole("button", { name: "문서번호" });
  expect(screen.queryByRole("button", { name: "번호와 서명" })).toBeNull();
  expect(screen.queryByRole("button", { name: "서명: 직인" })).toBeNull();
});
