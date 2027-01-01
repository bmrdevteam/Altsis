import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "fs";
import { join } from "path";
import NavbarIconButton from "./NavbarIconButton";
import useNavbarPanel, { useNavbarPanelOpen } from "./useNavbarPanel";

const Panel = ({ icon, label, stays }: { icon: "notification" | "chat"; label: string; stays?: boolean }) => {
  const [open, setOpen] = useState(false);
  useNavbarPanel(label === "Alter" ? "alter" : icon, open, (opener) => {
    if (!stays || opener !== "alter") setOpen(false);
  });
  return <NavbarIconButton icon={icon} label={label} count={0} open={open} onClick={() => setOpen((now) => !now)} />;
};

const isOpen = (name: string) => screen.getByRole("button", { name }).getAttribute("aria-expanded") === "true";
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

describe("상단바의 창은 한 번에 하나만 열린다", () => {
  beforeEach(() => {
    render(
      <>
        <Panel icon="notification" label="알림" />
        <Panel icon="chat" label="메시지" />
      </>
    );
  });

  it("하나를 열면 먼저 열려 있던 창이 닫힌다", () => {
    press("메시지");
    expect([isOpen("알림"), isOpen("메시지")]).toEqual([false, true]);
    press("알림");
    expect([isOpen("알림"), isOpen("메시지")]).toEqual([true, false]);
    press("메시지");
    expect([isOpen("알림"), isOpen("메시지")]).toEqual([false, true]);
  });

  it("같은 단추를 다시 누르면 닫히고, 닫힌 창은 다른 창을 건드리지 않는다", () => {
    press("메시지");
    press("메시지");
    press("알림");
    expect([isOpen("알림"), isOpen("메시지")]).toEqual([true, false]);
  });
});

it("크게 연 메시지는 Alter를 열어도 남고, 알림을 열면 둘 다 닫힌다", () => {
  render(
    <>
      <Panel icon="notification" label="알림" />
      <Panel icon="chat" label="메시지" stays />
      <Panel icon="chat" label="Alter" />
    </>
  );
  press("메시지");
  press("Alter");
  expect([isOpen("메시지"), isOpen("Alter")]).toEqual([true, true]);
  press("알림");
  expect([isOpen("알림"), isOpen("메시지"), isOpen("Alter")]).toEqual([true, false, false]);
});

it("다른 창이 열려 있는지 안다(나란히 둘 때 서로 자리를 비운다)", () => {
  const Beside = () => <p>{useNavbarPanelOpen("chat") ? "나란히" : "혼자"}</p>;
  render(
    <>
      <Panel icon="chat" label="메시지" />
      <Beside />
    </>
  );
  expect(screen.getByText("혼자")).toBeTruthy();
  press("메시지");
  expect(screen.getByText("나란히")).toBeTruthy();
  press("메시지");
  expect(screen.getByText("혼자")).toBeTruthy();
});

it("안 읽은 수는 단추의 이름에도 들어간다", () => {
  render(<NavbarIconButton icon="chat" label="메시지" count={3} open={false} onClick={() => {}} />);
  expect(screen.getByRole("button", { name: "메시지 3" }).getAttribute("data-count")).toBe("3");
});

it("바깥 누름 받이는 상단바를 덮지 않는다(창을 연 채 옆 단추를 누른다)", () => {
  const css = readFileSync(join(__dirname, "chatUi/chatUi.module.scss"), "utf8");
  expect(css).toMatch(/^\.overlay \{\s*position: fixed;\s*inset: 56px 0 0 0;/m);
});
