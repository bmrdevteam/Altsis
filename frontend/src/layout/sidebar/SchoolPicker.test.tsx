import { fireEvent, render, screen, within } from "@testing-library/react";
import SchoolPicker from "./SchoolPicker";

const mockNavigate = jest.fn();
const mockChange = jest.fn();
let mockSchools: object[] = [];
jest.mock("hooks/useAppNavigate", () => ({ useAppNavigate: () => mockNavigate }));
jest.mock("contexts/authContext", () => ({
  useAuth: () => ({
    currentUser: { academyId: "alpha", schools: mockSchools },
    currentSchool: { _id: "s1", schoolId: "moon", schoolName: "달빛고등학교", logo: "moon.png" },
    changeSchool: mockChange,
  }),
}));

const moon = { school: "s1", schoolId: "moon", schoolName: "달빛고등학교", logo: "moon.png" };
const wind = { school: "s2", schoolId: "wind", schoolName: "바람초등학교" };
const open = () => fireEvent.click(screen.getByRole("button", { name: "달빛고등학교, 학교 바꾸기" }));

beforeEach(() => {
  mockSchools = [moon, wind];
  mockNavigate.mockClear();
  mockChange.mockClear();
});

test("목록에 로고가 보이고, 로고가 없는 학교는 이름 두 글자가 보인다", () => {
  render(<SchoolPicker folded={false} />);
  open();
  const [first, second] = screen.getAllByRole("menuitem");
  expect(first.querySelector("img")?.getAttribute("src")).toBe("moon.png");
  expect(first.getAttribute("aria-current")).toBe("true");
  expect(second.querySelector("img")).toBeNull();
  expect(within(second).getByText("바람")).toBeTruthy();
});

test("다른 학교를 고르면 그 학교로 옮기고 목록을 닫는다", () => {
  render(<SchoolPicker folded />);
  open();
  fireEvent.click(screen.getByRole("menuitem", { name: /바람초등학교/ }));
  expect(mockChange).toHaveBeenCalledWith("s2");
  expect(mockNavigate).toHaveBeenCalledWith("/alpha/wind/", { replace: true });
  expect(screen.queryByRole("menu")).toBeNull();
});

test("지금 학교를 고르면 닫기만 한다", () => {
  render(<SchoolPicker folded={false} />);
  open();
  fireEvent.click(screen.getByRole("menuitem", { name: /달빛고등학교/ }));
  expect(mockChange).not.toHaveBeenCalled();
  expect(screen.queryByRole("menu")).toBeNull();
});

test("학교가 하나면 단추가 아니라 이름표다", () => {
  mockSchools = [moon];
  render(<SchoolPicker folded={false} />);
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.getByText("달빛고등학교")).toBeTruthy();
});

test("로고가 열리지 않으면 이름 두 글자로 바뀐다", () => {
  mockSchools = [moon];
  const { container } = render(<SchoolPicker folded={false} />);
  fireEvent.error(container.querySelector("img") as HTMLImageElement);
  expect(container.querySelector("img")).toBeNull();
  expect(screen.getByText("달빛")).toBeTruthy();
});
