import { act, fireEvent, render, screen } from "@testing-library/react";
import { onComposeRequest } from "layout/navbar/chatUi/composeRequest";
import { MENU_SETTLE_MS } from "./AnswerMenu";
import WebDocCard from "./WebDocCard";
import { ALTER_COMPOSE_CHANNEL, WEB_DOC_MAX_BYTES, webDocFromFence } from "./webDoc";

const PAGE = "<!doctype html><html><head><title>테트리스</title></head><body><script>let s = 0;</script></body></html>";
const doc = webDocFromFence("html", PAGE)!;

/** 실행 창(미리보기를 뜨는 창과 구분) */
const RUN_FRAME = 'iframe[title="테트리스 실행 화면"]';

const openMenu = () => {
  fireEvent.click(screen.getByRole("button", { name: "테트리스 메뉴" }));
  act(() => {
    jest.advanceTimersByTime(MENU_SETTLE_MS + 10);
  });
};

beforeEach(() => {
  jest.useFakeTimers();
  window.localStorage.clear();
});
afterEach(() => {
  jest.useRealTimers();
});

describe("Alter 웹 문서 카드(시안 F·H)", () => {
  it("처음에는 실행하지 않고, 실행을 눌러야 막힌 실행 창이 생긴다", () => {
    const { container } = render(<WebDocCard doc={doc} />);
    expect(container.querySelector(RUN_FRAME)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "실행" }));
    const frame = container.querySelector(RUN_FRAME);
    expect(frame).not.toBeNull();
    expect(frame?.getAttribute("sandbox")).toBe("allow-scripts");
    expect(frame?.getAttribute("srcdoc")).toContain("Content-Security-Policy");
    expect(frame?.getAttribute("srcdoc")).toContain("connect-src 'none'");
    expect(frame?.getAttribute("allow")).toContain("camera 'none'");
  });

  it("카드에는 이름만 두고 글자 수·실행 여부·막힌 창 안내 같은 설명 줄은 두지 않는다", () => {
    render(<WebDocCard doc={doc} />);
    expect(screen.queryByText(/HTML .*자|아직 실행하지 않음|자동으로 실행하지 않아요|따로 막힌 창/)).toBeNull();
  });

  it("미리보기 어디를 눌러도 실행된다", () => {
    const { container } = render(<WebDocCard doc={doc} />);
    fireEvent.click(container.querySelector("[class*=previewBtn]")!);
    expect(container.querySelector(RUN_FRAME)).not.toBeNull();
  });

  it("멈추기는 실행 창을 화면에서 뺀다", () => {
    const { container } = render(<WebDocCard doc={doc} />);
    fireEvent.click(screen.getByRole("button", { name: "실행" }));
    fireEvent.click(screen.getByRole("button", { name: "멈추기" }));
    expect(container.querySelector(RUN_FRAME)).toBeNull();
    expect(screen.getByRole("button", { name: "실행" })).toBeTruthy();
  });

  it("문서가 다른 주소로 옮겨 가려 하면 멈추고 알린다", () => {
    const { container } = render(<WebDocCard doc={doc} />);
    fireEvent.click(screen.getByRole("button", { name: "실행" }));
    const frame = container.querySelector(RUN_FRAME)!;
    fireEvent.load(frame);
    fireEvent.load(frame);
    expect(container.querySelector(RUN_FRAME)).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("멈췄어요");
  });

  it("메뉴의 고쳐 달라고 하기는 Alter 입력칸에 채워 달라고 알린다", () => {
    const got: string[] = [];
    const off = onComposeRequest(ALTER_COMPOSE_CHANNEL, (text) => got.push(text));
    render(<WebDocCard doc={doc} />);
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "고쳐 달라고 하기" }));
    off();
    expect(got).toEqual(["「테트리스」에서 고칠 점: "]);
  });

  it("코드 보기는 전체 화면에서 줄 번호와 함께 코드를 보이고, Esc로 닫는다", () => {
    render(<WebDocCard doc={doc} />);
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "코드 보기" }));
    expect(screen.getByRole("dialog", { name: "테트리스 웹 문서" })).toBeTruthy();
    expect(screen.getByLabelText("웹 문서 코드").textContent).toContain("<title>테트리스</title>");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("버린 문서는 한 줄로 접고, 다시 보기로 되돌린다", () => {
    render(<WebDocCard doc={doc} />);
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "이 문서 버리기" }));
    expect(screen.getByText(/버린 웹 문서/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "다시 보기" }));
    expect(screen.getByRole("button", { name: "실행" })).toBeTruthy();
  });

  it("너무 큰 문서는 실행하지 않고 코드 보기만 둔다", () => {
    render(<WebDocCard doc={{ ...doc, bytes: WEB_DOC_MAX_BYTES + 1 }} />);
    expect(screen.queryByRole("button", { name: "실행" })).toBeNull();
    expect(screen.getByRole("button", { name: "코드 보기" })).toBeTruthy();
  });

  it("고친 웹 문서는 같은 문서의 몇 번째 판인지만 보인다", () => {
    render(<WebDocCard doc={{ ...doc, version: 2 }} />);
    expect(screen.getByText("2판")).toBeTruthy();
  });

  describe("휴대폰 폭(시안 G2·G3)", () => {
    const wide = window.innerWidth;
    beforeEach(() => {
      Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    });
    afterEach(() => {
      Object.defineProperty(window, "innerWidth", { configurable: true, value: wide });
    });

    it("대화에는 한 줄 카드만 두고, 실행하면 화면 전체에서 돈다", () => {
      const { container } = render(<WebDocCard doc={{ ...doc, version: 2 }} />);
      expect(screen.getByText("2판")).toBeTruthy();
      expect(container.querySelector("[class*=thumb]")).not.toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "실행" }));
      expect(container.querySelector(RUN_FRAME)).toBeNull();
      const dialog = screen.getByRole("dialog", { name: "테트리스 웹 문서" });
      expect(dialog.querySelector(RUN_FRAME)?.getAttribute("sandbox")).toBe("allow-scripts");
      fireEvent.click(screen.getByRole("button", { name: "닫기" }));
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(document.querySelector(RUN_FRAME)).toBeNull();
    });
  });
});
