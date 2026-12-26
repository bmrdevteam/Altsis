/** 글·그림 두 줄 목록: 접힘, 제공자와 키 저장, 키가 필요한 때와 아닌 때. */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import i18n from "i18n";
import AiRoleList from "./AiRoleList";

const mockR = jest.fn();
const mockU = jest.fn();
jest.mock("hooks/useDatabase", () => () => ({ R: mockR, U: mockU }));

const ko = i18n.getFixedT("ko");
const LOCATION = "academies/a1/ai/image";
const NOT_SET = { selected: "none", ready: false, apiKeyHint: null, sharedProvider: null, textName: "Claude Haiku 5.5" };
const text = () => screen.getByRole("button", { name: /^글/ });
const image = () => screen.getByRole("button", { name: /^그림/ });
const show = (props = {}) =>
  render(
    <AiRoleList location={LOCATION} savedText="anthropic/claude-haiku-5-5" {...props}>
      <input aria-label="글 설정" />
    </AiRoleList>
  );

beforeEach(() => {
  mockR.mockReset().mockResolvedValue(NOT_SET);
  mockU.mockReset();
  window.alert = jest.fn();
});

test("평소에는 두 줄만 보이고, 누른 줄만 펴진다", async () => {
  show();
  await waitFor(() => expect(text().textContent).toBe("글Claude Haiku 5.5"));
  expect(image().textContent).toBe("그림사용 안 함");
  expect(screen.queryByRole("textbox")).toBeNull();
  fireEvent.click(text());
  expect(screen.getByLabelText("글 설정")).toBeTruthy();
  fireEvent.click(image());
  expect(screen.queryByLabelText("글 설정")).toBeNull();
  expect(screen.getAllByRole("radio").length).toBe(3);
});

test("Gemini와 키를 저장하면 목록의 이름이 바뀌고, 키가 없으면 보내지 않는다", async () => {
  mockU.mockResolvedValue({ ...NOT_SET, selected: "gemini", ready: true, apiKeyHint: "AIza••••1234" });
  show();
  fireEvent.click(image());
  fireEvent.click(await screen.findByLabelText("Google Gemini"));
  fireEvent.click(screen.getByText(ko("owner:action.save")));
  expect(window.alert).toHaveBeenCalledWith(ko("owner:ai.needKey"));
  expect(mockU).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("API 키"), { target: { value: " g-key " } });
  fireEvent.click(screen.getByText(ko("owner:action.save")));
  await waitFor(() => expect(image().textContent).toBe("그림Google Gemini"));
  expect(mockU).toHaveBeenCalledWith({ location: LOCATION, data: { provider: "gemini", apiKey: "g-key" } });
  expect(screen.getByPlaceholderText("AIza••••1234")).toBeTruthy();
});

test("글과 같은 회사면 키 없이 저장하고, 「사용 안 함」이면 키 칸이 없다", async () => {
  mockR.mockResolvedValue({ ...NOT_SET, selected: "gemini", ready: true, sharedProvider: "gemini" });
  mockU.mockResolvedValue(NOT_SET);
  show({ imageOff: true });
  fireEvent.click(image());
  expect(await screen.findByPlaceholderText(ko("owner:ai.image.sharedKey"))).toBeTruthy();
  expect(screen.getByText(ko("owner:ai.image.featureOff"))).toBeTruthy();
  fireEvent.click(screen.getByLabelText("사용 안 함"));
  expect(screen.queryByLabelText("API 키")).toBeNull();
  fireEvent.click(screen.getByText(ko("owner:action.save")));
  await waitFor(() => expect(mockU).toHaveBeenCalledWith({ location: LOCATION, data: { provider: "none" } }));
});

test("글 키가 아직 없으면 글 설정을 펴 두고, 쓰던 칸은 저장한 뒤에도 접지 않는다", async () => {
  const { rerender } = show({ savedText: "" });
  fireEvent.focus(screen.getByLabelText("글 설정"));
  rerender(
    <AiRoleList location={LOCATION} savedText="openai/x">
      <input aria-label="글 설정" />
    </AiRoleList>
  );
  await waitFor(() => expect(mockR).toHaveBeenCalledTimes(2));
  expect(screen.getByLabelText("글 설정")).toBeTruthy();
});
