/** 계획서를 이미 쓴 학기에 원본에 더한 칸 반영하기 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import i18n from "i18n";
import SyllabusFormUpdates from "./SyllabusFormUpdates";

const mockApply = jest.fn();
const mockAlert = jest.fn();
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({ SeasonAPI: { USeasonFormSyllabus: mockApply } }),
  ALERT_ERROR: (err: unknown) => mockAlert(err),
}));

const updates = { written: 10, forms: [{ _id: "f1", title: "강의계획서", added: ["사진", ""] }] };
beforeAll(() => { i18n.changeLanguage("ko"); });
beforeEach(() => { mockApply.mockReset().mockResolvedValue({}); mockAlert.mockReset(); });

test("더할 칸을 보이고, 누르면 그 양식을 학기에 반영한 뒤 다시 읽는다", async () => {
  const onApplied = jest.fn();
  render(<SyllabusFormUpdates season="s1" updates={updates} onApplied={onApplied} />);
  expect(screen.getByText("사진")).toBeInTheDocument();
  expect(screen.getByText("이름 없는 칸")).toBeInTheDocument();
  expect(screen.getByText("쓴 계획서 10개는 그대로")).toBeInTheDocument();
  await act(async () => { fireEvent.click(screen.getByText("칸 더하기")); });
  expect(mockApply).toHaveBeenCalledWith({ params: { _id: "s1" }, data: { form: "f1" } });
  expect(onApplied).toHaveBeenCalledTimes(1);
});

test("더한 칸 없이 모양만 바뀐 양식은 「반영」으로 보인다", () => {
  render(<SyllabusFormUpdates season="s1" updates={{ written: 1, forms: [{ _id: "f1", title: "강의계획서", added: [] }] }} onApplied={jest.fn()} />);
  expect(screen.getByText("반영")).toBeInTheDocument();
});

test("서버가 거절하면 알리고 다시 읽지 않는다", async () => {
  mockApply.mockRejectedValue(new Error("409"));
  const onApplied = jest.fn();
  render(<SyllabusFormUpdates season="s1" updates={updates} onApplied={onApplied} />);
  await act(async () => { fireEvent.click(screen.getByText("칸 더하기")); });
  expect(mockAlert).toHaveBeenCalledTimes(1);
  expect(onApplied).not.toHaveBeenCalled();
});
