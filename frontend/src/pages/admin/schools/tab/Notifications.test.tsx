import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { TSchool } from "types/schools";
import Notifications from "./Notifications";

const mockSave = jest.fn();
const mockPatch = jest.fn();
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({ SchoolAPI: { USchoolNotificationEvents: mockSave } }),
  ALERT_ERROR: jest.fn(),
}));
jest.mock("contexts/authContext", () => ({
  useAuth: () => ({
    currentSchool: { _id: "s1" },
    patchCurrentSchool: mockPatch,
  }),
}));

const Page = ({ school = {} }: { school?: Partial<TSchool> }) => {
  const [data, setData] = useState<TSchool | undefined>({
    _id: "s1",
    ...school,
  } as TSchool);
  return <Notifications schoolData={data!} setSchoolData={setData} />;
};

test("끄면 그 칸만 저장하고, 서버가 돌려준 값으로 바뀐다", async () => {
  const saved = {
    notificationEvents: { classInvitation: false },
    boardNotificationEvents: { newPost: false },
  };
  mockSave.mockResolvedValue(saved);
  render(<Page />);
  const toggle = screen.getByLabelText("수업 초대") as HTMLInputElement;
  expect(toggle.checked).toBe(true);
  expect((screen.getByLabelText("새 게시글") as HTMLInputElement).checked).toBe(
    false,
  );

  fireEvent.click(toggle);
  await waitFor(() => expect(toggle.checked).toBe(false));
  expect(mockSave).toHaveBeenCalledWith({
    params: { _id: "s1" },
    data: { notificationEvents: { classInvitation: false } },
  });
  expect(mockPatch).toHaveBeenCalledWith(saved);
});

test("보드를 쓰지 않는 학교에는 보드 묶음이 없다", () => {
  render(<Page school={{ boardEnabled: false }} />);
  expect(screen.queryByLabelText("새 게시글")).toBeNull();
  expect(screen.getByLabelText("학교 일정")).toBeTruthy();
});
