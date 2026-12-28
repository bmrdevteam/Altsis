import { act, fireEvent, render, screen } from "@testing-library/react";
import RemoveBulkPopup from "./Index";

const mockRemove = jest.fn();
jest.mock("hooks/useAPIv2", () => ({ __esModule: true, default: () => ({ UserAPI: { DUser: mockRemove } }), ALERT_ERROR: jest.fn() }));

const person = (userName: string, auth = "member") => ({ _id: userName, userId: `${userName}1`, userName, auth });
const open = (list: ReturnType<typeof person>[]) => {
  const popUserList = jest.fn();
  render(<RemoveBulkPopup setPopupActive={jest.fn()} selectedUserList={list} popUserList={popUserList} />);
  return popUserList;
};
beforeEach(() => mockRemove.mockReset().mockResolvedValue({}));

test("누구를 지우는지 보이고, 한 번 더 눌러야 지운다", async () => {
  const popUserList = open([person("가온"), person("나래")]);
  expect(screen.getByText("가온 (가온1)")).toBeInTheDocument();
  expect(mockRemove).not.toHaveBeenCalled();
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "2명 삭제" })));
  expect(mockRemove.mock.calls.map(([{ params }]) => params._id)).toEqual(["가온", "나래"]);
  expect(popUserList).toHaveBeenCalledWith(["가온", "나래"]);
});

test("관리자가 들었으면 지울 수 없다", () => {
  open([person("가온"), person("관리", "admin")]);
  expect(screen.getByRole("button", { name: "2명 삭제" })).toBeDisabled();
  expect(screen.getByText("관리자는 삭제할 수 없습니다.")).toBeInTheDocument();
});
