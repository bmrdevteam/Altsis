import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import Ribbon from "./Ribbon";

const Screen = ({ open }: { open?: boolean }) => {
  const [tab, setTab] = useState("home");
  const tabs = [
    { id: "home", label: "홈", tools: <button>굵게</button> },
    { id: "insert", label: "삽입", tools: <button>그림</button> },
  ];
  return <Ribbon tabs={tabs} tab={tab} onTab={setTab} open={open} />;
};
const press = (name: string, role = "button") => fireEvent.click(screen.getByRole(role, { name }));

beforeEach(() => window.localStorage.clear());

test("고른 탭의 도구만 보인다", () => {
  render(<Screen />);
  expect(screen.getByText("굵게")).toBeInTheDocument();
  press("삽입", "tab");
  expect(screen.queryByText("굵게")).toBeNull();
  expect(screen.getByText("그림")).toBeInTheDocument();
});

test("접으면 다음에 열어도 접혀 있고, 탭을 누르면 펴진다", () => {
  const first = render(<Screen />);
  press("도구 접기");
  expect(screen.queryByText("굵게")).toBeNull();
  first.unmount();
  render(<Screen />);
  expect(screen.queryByText("굵게")).toBeNull();
  press("삽입", "tab");
  expect(screen.getByText("그림")).toBeInTheDocument();
});

test("접어 두었어도 표 크기 창처럼 꼭 보여야 하면 보인다", () => {
  window.localStorage.setItem("altsis.editor.ribbonFolded", "1");
  render(<Screen open />);
  expect(screen.getByText("굵게")).toBeInTheDocument();
});

test("도구를 눌러도 문서의 초점을 빼앗지 않는다", () => {
  render(<Screen />);
  expect(fireEvent.mouseDown(screen.getByText("굵게"))).toBe(false);
});

describe("좁은 칸", () => {
  const real = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
  beforeEach(() => {
    (globalThis as any).ResizeObserver = class {
      observe() {}
      disconnect() {}
    };
    Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, value: 360 });
  });
  afterEach(() => {
    delete (globalThis as any).ResizeObserver;
    if (real) Object.defineProperty(HTMLElement.prototype, "clientWidth", real);
    else delete (HTMLElement.prototype as any).clientWidth;
  });

  test("탭을 고르는 칸 하나로 줄고, 접어 두었어도 도구가 보인다", () => {
    window.localStorage.setItem("altsis.editor.ribbonFolded", "1");
    render(<Screen />);
    expect(screen.queryByRole("tab")).toBeNull();
    fireEvent.change(screen.getByRole("combobox", { name: "편집 도구" }), { target: { value: "insert" } });
    expect(screen.getByText("그림")).toBeInTheDocument();
  });
});
