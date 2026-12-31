/** 소유자 「키 관리」: 줄마다의 상태, 새 키 저장, 거절된 키, 바꿀 날, AWS가 저절로 바뀌는 서버 */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import i18n from "i18n";
import OwnerKeys from "./Index";
import { badgeOf } from "./keyModel";

const mockApi = { RPlatformKeys: jest.fn(), CPlatformKeysCheck: jest.fn(), UPlatformKeys: jest.fn(), UPlatformKeyDay: jest.fn(), UPlatformAiKey: jest.fn() };
const mockAlertError = jest.fn();
jest.mock("hooks/usePlatformKeysAPI", () => ({ __esModule: true, default: () => mockApi }));
jest.mock("hooks/useAPIv2", () => ({ ALERT_ERROR: (err: unknown) => mockAlertError(err) }));
jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentUser: { academyId: "root" } }) }));
jest.mock("hooks/useAppPrefix", () => ({ useAppPrefix: () => "" }));
jest.mock("hooks/useMediaQuery", () => ({ __esModule: true, default: () => false }));

const ko = i18n.getFixedT("ko", "owner");
const keys = (more = {}) => ({
  services: {
    google: {
      on: true,
      changeOn: "2027-01-15",
      due: "due",
      fields: [
        { name: "GOOGLE_CLIENT_ID", secret: false, saved: true, value: "a.apps.googleusercontent.com" },
        { name: "GOOGLE_CLIENT_SECRET", secret: true, saved: true },
      ],
    },
    pixabay: { on: false, changeOn: null, due: null, fields: [{ name: "PIXABAY_API_KEY", secret: true, saved: false }] },
    ai: { on: true, changeOn: null, due: null, provider: "openai" },
  },
  googleRedirectUri: "https://next.example/cb",
  awsRotatesItself: false,
  ...more,
});

const show = () => render(<RouterProvider router={createMemoryRouter([{ path: "*", element: <OwnerKeys /> }], { initialEntries: ["/owner/keys"] })} />);
const rowOf = (name: string) => screen.findByRole("button", { name: new RegExp(`^${name}`) });

beforeEach(() => {
  jest.clearAllMocks();
  mockApi.RPlatformKeys.mockResolvedValue(keys());
  mockApi.CPlatformKeysCheck.mockResolvedValue({ google: "ok", pixabay: "off", ai: "ok", aws: "ok", mongodb: "ok", redis: "unknown" });
});

test("안 되는 키가 먼저고, 그다음이 바꿀 날이다", () => {
  expect([badgeOf("ok"), badgeOf("ok", "due"), badgeOf("bad", "due"), badgeOf("off", "soon"), badgeOf(undefined), badgeOf(undefined, "soon")]).toEqual(["ok", "due", "bad", "off", "checking", "soon"]);
});

test("줄마다 상태를 보인다", async () => {
  show();
  expect(await rowOf(ko("keys.name.google"))).toHaveTextContent(ko("keys.badge.due"));
  expect(await rowOf("Pixabay")).toHaveTextContent(ko("keys.badge.off"));
  await waitFor(() => expect(screen.getByRole("button", { name: new RegExp(`^${ko("keys.name.ai")}`) })).toHaveTextContent(ko("keys.badge.ok")));
  const server = within(screen.getByRole("heading", { name: ko("keys.onServer") }).closest("section") as HTMLElement);
  ["AWS", "MongoDB", "Redis", ko("keys.name.locked")].forEach((name) => expect(server.getByText(name)).toBeInTheDocument());
  expect(server.getByText(ko("keys.badge.unknown"))).toBeInTheDocument();
});

test("서버가 AWS 역할을 쓰면 저절로 바뀌는 것으로 옮긴다", async () => {
  mockApi.RPlatformKeys.mockResolvedValue(keys({ awsRotatesItself: true }));
  show();
  const itself = within((await screen.findByRole("heading", { name: ko("keys.itself") })).closest("section") as HTMLElement);
  expect(itself.getByText("AWS")).toBeInTheDocument();
  expect(screen.getAllByText("AWS")).toHaveLength(1);
});

test("바꾼 칸만 보내고, 저장하면 칸을 비운다. 저장된 비밀 값은 보이지 않는다", async () => {
  mockApi.UPlatformKeys.mockResolvedValue({ ...keys(), services: { ...keys().services, google: { ...keys().services.google, changeOn: "2028-01-15", due: null } }, state: "ok" });
  show();
  fireEvent.click(await rowOf(ko("keys.name.google")));
  const secret = screen.getByLabelText(ko("keys.field.clientSecret"));
  expect(secret).toHaveAttribute("type", "password");
  expect(secret).toHaveAttribute("placeholder", ko("keys.saved"));
  expect(screen.getByText("https://next.example/cb")).toBeInTheDocument();
  const save = screen.getByRole("button", { name: ko("action.save") });
  expect(save).toBeDisabled();
  fireEvent.change(secret, { target: { value: " new-secret " } });
  fireEvent.click(save);
  await waitFor(() => expect(secret).toHaveValue(""));
  expect(mockApi.UPlatformKeys).toHaveBeenCalledWith("google", { GOOGLE_CLIENT_SECRET: "new-secret" });
  expect(await rowOf(ko("keys.name.google"))).toHaveTextContent(ko("keys.badge.ok"));
});

test("거절된 키는 적은 글을 남기고 알린다", async () => {
  mockApi.UPlatformKeys.mockRejectedValue(new Error("KEY_REFUSED"));
  show();
  fireEvent.click(await rowOf("Pixabay"));
  const input = screen.getByLabelText(ko("keys.field.newKey"));
  fireEvent.change(input, { target: { value: "wrong" } });
  fireEvent.click(screen.getByRole("button", { name: ko("action.save") }));
  await waitFor(() => expect(mockAlertError).toHaveBeenCalled());
  expect(input).toHaveValue("wrong");
});

test("바꿀 날은 고르면 바로 저장되고, 비우면 지운다", async () => {
  mockApi.UPlatformKeyDay.mockResolvedValue(keys());
  show();
  fireEvent.click(await rowOf(ko("keys.name.google")));
  const day = screen.getByLabelText(ko("keys.changeOn"));
  fireEvent.change(day, { target: { value: "2027-05-01" } });
  await waitFor(() => expect(mockApi.UPlatformKeyDay).toHaveBeenCalledWith("google", "2027-05-01"));
  await waitFor(() => expect(day).toBeEnabled());
  fireEvent.change(day, { target: { value: "" } });
  await waitFor(() => expect(mockApi.UPlatformKeyDay).toHaveBeenLastCalledWith("google", null));
});
