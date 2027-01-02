import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import Add from "./Add";

const mockRSchools = jest.fn();
const mockCUser = jest.fn();
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({ SchoolAPI: { RSchools: mockRSchools }, UserAPI: { CUser: mockCUser } }),
  ALERT_ERROR: jest.fn(),
}));

const one = { _id: "s1", schoolId: "sunny", schoolName: "햇살학교" };
const two = { _id: "s2", schoolId: "moon", schoolName: "달빛학교" };
const open = (schools: object[]) => {
  mockRSchools.mockResolvedValue({ schools });
  render(<Add setPopupAcitve={jest.fn()} addUserList={jest.fn()} setUser={jest.fn()} setEditPopupActive={jest.fn()} />);
};
const create = async () => {
  fireEvent.change(screen.getByLabelText(/^ID/), { target: { value: "s27001" } });
  fireEvent.change(screen.getByLabelText(/^이름/), { target: { value: "강도윤" } });
  fireEvent.change(screen.getByLabelText(/^비밀번호/), { target: { value: "abcdefg1!" } });
  fireEvent.click(screen.getByRole("button", { name: "생성" }));
  await waitFor(() => expect(mockCUser).toHaveBeenCalled());
  return mockCUser.mock.calls[0][0].data;
};

beforeEach(() => {
  jest.clearAllMocks();
  window.alert = jest.fn();
  (global as any).SUCCESS_MESSAGE = "ok";
  mockCUser.mockResolvedValue({ user: {} });
});

test("학교가 하나뿐이면 고르지 않아도 그 학교에 들어간다", async () => {
  open([one]);
  await screen.findByText("햇살학교");
  expect((await create()).schools).toEqual([{ school: "s1", schoolId: "sunny", schoolName: "햇살학교", schoolAuth: "member" }]);
});

test("학교가 여럿이면 미리 넣지 않는다", async () => {
  open([one, two]);
  await waitFor(() => expect(mockRSchools).toHaveBeenCalled());
  expect((await create()).schools).toEqual([]);
});
