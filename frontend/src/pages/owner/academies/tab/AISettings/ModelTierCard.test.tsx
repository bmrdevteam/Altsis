/** 고급 모델 고르기: 후보와 배수, 저장, 후보 없음, 키 없음. */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import i18n from "i18n";
import ModelTierCard from "./ModelTierCard";

const mockR = jest.fn();
const mockU = jest.fn();
jest.mock("hooks/useDatabase", () => () => ({ R: mockR, U: mockU }));
jest.mock("hooks/useAPIv2", () => ({ __esModule: true, ALERT_ERROR: jest.fn() }));

const ko = i18n.getFixedT("ko");
const base = { model: "h", name: "바탕", rate: 1 };
const setting = { base, choices: [{ model: "s", name: "상위", rate: 40 }], selected: "s" };
const LOCATION = "academies/a1/ai/upper-model";

beforeEach(() => {
  mockR.mockReset();
  mockU.mockReset();
  window.alert = jest.fn();
});

test("후보를 배수와 함께 보이고, 「쓰지 않음」으로 바꿔 저장한다", async () => {
  mockR.mockResolvedValue(setting);
  mockU.mockResolvedValue({ ...setting, selected: "none" });
  render(<ModelTierCard location={LOCATION} savedBase="anthropic/h" />);
  const select = (await screen.findByLabelText("고급 모델")) as HTMLSelectElement;
  expect(select.value).toBe("s");
  expect(Array.from(select.options).map((one) => one.textContent)).toEqual([ko("owner:ai.upper.none"), "상위 · Alt 40배"]);
  expect(screen.getByText(/바탕 · Alt 1배/)).toBeTruthy();
  fireEvent.change(select, { target: { value: "none" } });
  fireEvent.click(screen.getByText(ko("owner:action.save")));
  await waitFor(() => expect(mockU).toHaveBeenCalledWith({ location: LOCATION, data: { selected: "none" } }));
  await waitFor(() => expect(window.alert).toHaveBeenCalled());
});

test("후보가 없으면 아직 없다고 적고, 기본 모델이 바뀌면 다시 읽는다", async () => {
  mockR.mockResolvedValueOnce({ base, choices: [], selected: "none" }).mockResolvedValueOnce(setting);
  const { rerender } = render(<ModelTierCard location={LOCATION} savedBase="openai/x" />);
  expect(await screen.findByText(ko("owner:ai.upper.empty"))).toBeTruthy();
  rerender(<ModelTierCard location={LOCATION} savedBase="anthropic/h" />);
  expect(await screen.findByLabelText("고급 모델")).toBeTruthy();
});

test("등록한 키가 없으면 읽지 않고 고급 모델 칸도 없다", () => {
  render(<ModelTierCard location={LOCATION} savedBase="">칸</ModelTierCard>);
  expect(mockR).not.toHaveBeenCalled();
  expect(screen.queryByText("고급 모델")).toBeNull();
});
