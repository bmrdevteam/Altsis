/** 소유자 화면의 시간대 고르기: 고르면 저장하고, 「지정 안 함」이면 빈 값을 보내 칸을 지운다. */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import i18n from "i18n";
import LanguageSetting from "./LanguageSetting";

const mockU = jest.fn();
jest.mock("hooks/useDatabase", () => () => ({ U: mockU }));
jest.mock("hooks/useAPIv2", () => ({ ALERT_ERROR: jest.fn() }));

const ko = i18n.getFixedT("ko");

beforeEach(() => {
  mockU.mockReset();
});

test("저장하지 않은 학원은 「지정 안 함」이고, 고르면 그 이름을 저장한다", async () => {
  const setAcademyData = jest.fn();
  const saved = { academyId: "a1", timezone: "America/New_York" };
  mockU.mockResolvedValue({ academy: saved });
  render(<LanguageSetting academyData={{ academyId: "a1" }} setAcademyData={setAcademyData} />);
  const select = screen.getByLabelText(ko("owner:timezone.label")) as HTMLSelectElement;
  expect(select.value).toBe("");
  expect(select.options[0].textContent).toBe(ko("owner:timezone.none"));

  fireEvent.change(select, { target: { value: "America/New_York" } });
  expect(mockU).toHaveBeenCalledWith({ location: "academies/a1/language", data: { timezone: "America/New_York" } });
  await waitFor(() => expect(setAcademyData).toHaveBeenCalledWith(saved));
});

test("저장한 학원은 그 시간대가 골라져 있고, 「지정 안 함」은 빈 값을 보낸다", () => {
  mockU.mockResolvedValue({ academy: { academyId: "a1" } });
  render(<LanguageSetting academyData={{ academyId: "a1", timezone: "Asia/Seoul" }} setAcademyData={jest.fn()} />);
  const select = screen.getByLabelText(ko("owner:timezone.label")) as HTMLSelectElement;
  expect(select.value).toBe("Asia/Seoul");
  fireEvent.change(select, { target: { value: "" } });
  expect(mockU).toHaveBeenCalledWith({ location: "academies/a1/language", data: { timezone: "" } });
});
