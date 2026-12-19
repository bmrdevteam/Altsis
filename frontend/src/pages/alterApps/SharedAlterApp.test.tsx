import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import SharedAlterApp from "./SharedAlterApp";
import { sharedAppClient } from "layout/navbar/alterUi/sharedAppClient";

jest.mock("layout/navbar/alterUi/sharedAppClient", () => ({
  ...jest.requireActual("layout/navbar/alterUi/sharedAppClient"),
  sharedAppClient: { open: jest.fn(), revoke: jest.fn(), create: jest.fn() },
}));
const client = sharedAppClient as jest.Mocked<typeof sharedAppClient>;

const APP = { _id: "a1", title: "성경 읽기 앱", html: "<!doctype html><html><body><script>1</script></body></html>", version: 2, ownerName: "조은길", isOwner: true };

const show = () =>
  render(
    <MemoryRouter initialEntries={["/bmr/bmrhs/alter-apps/a1"]}>
      <Routes>
        <Route path=":academyId/:schoolId/alter-apps/:appId" element={<SharedAlterApp />} />
      </Routes>
    </MemoryRouter>,
  );

describe("Alter 웹 앱 학교 안 링크 화면", () => {
  it("앱을 막힌 창에서 열고, 누가 만든 몇 판인지 보인다", async () => {
    client.open.mockResolvedValue(APP);
    const { container } = show();
    expect(await screen.findByText("성경 읽기 앱")).toBeTruthy();
    expect(screen.getByText("조은길 님이 Alter로 만든 앱 · 2판")).toBeTruthy();
    expect(client.open).toHaveBeenCalledWith("a1");
    const frame = container.querySelector("iframe");
    expect(frame?.getAttribute("sandbox")).toBe("allow-scripts");
    expect(frame?.getAttribute("srcdoc")).toContain("connect-src 'none'");
  });

  it("만든 사람은 링크를 끌 수 있다", async () => {
    client.open.mockResolvedValue(APP);
    client.revoke.mockResolvedValue({ ok: true });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "링크 끄기" }));
    expect(await screen.findByText(/링크를 껐어요/)).toBeTruthy();
    expect(client.revoke).toHaveBeenCalledWith("a1");
  });

  it("열 수 없는 링크는 서버가 알려 준 까닭을 보인다", async () => {
    client.open.mockRejectedValue({ response: { data: { message: "이 학교 사람만 열 수 있습니다." } } });
    show();
    expect(await screen.findByText("이 학교 사람만 열 수 있습니다.")).toBeTruthy();
  });
});
