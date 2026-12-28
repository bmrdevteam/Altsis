import { ReactElement, act } from "react";
import { createRoot, Root } from "react-dom/client";
import DraftPreviewShell from "./DraftPreviewShell";
import { DraftCardActionsContext, type TDraftCardActions } from "./draftCardActions";

// 마크다운 보기는 ESM 묶음을 쓴다. 이 시험은 카드의 줄과 단추만 보므로 글 그대로 그린다.
jest.mock("./DraftRichBody", () => ({ __esModule: true, default: ({ content }: { content: string }) => <div>{content}</div> }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
});

const mount = (ui: ReactElement) => {
  // eslint-disable-next-line testing-library/no-unnecessary-act -- react-dom/client root.render (Testing Library 아님)
  act(() => {
    root.render(ui);
  });
};

const buttons = () => Array.from(document.querySelectorAll("button"));
const button = (name: string) => buttons().find((b) => b.textContent === name || b.getAttribute("aria-label") === name);

const shell = (card: TDraftCardActions = {}, extra: Partial<Parameters<typeof DraftPreviewShell>[0]> = {}) => (
  <DraftCardActionsContext.Provider value={card}>
    <DraftPreviewShell
      title="물품 구입 기안"
      meta={["4칸 중 3칸 채움", "아직 넣지 않음"]}
      checkNote="확인할 칸 1개: 납품 날짜"
      actions={<button type="button">양식에 넣기</button>}
      menu={[{ key: "csv", label: "표(CSV)로 받기", onSelect: jest.fn() }]}
      {...extra}
    >
      <p>구입 목적</p>
    </DraftPreviewShell>
  </DraftCardActionsContext.Provider>
);

const openMenu = () => {
  act(() => button("물품 구입 기안 더 보기")!.click());
  return Array.from(document.querySelectorAll("[role='menuitem']")).map((b) => b.textContent);
};

describe("초안 카드(시안 E)", () => {
  it("머리에 이름과 짧은 정보, 확인할 것 한 줄, 잘린 미리보기", () => {
    mount(shell());
    const card = container.querySelector("section")!;
    expect(card.getAttribute("aria-label")).toBe("물품 구입 기안");
    expect(card.textContent).toContain("4칸 중 3칸 채움 · 아직 넣지 않음");
    expect(card.textContent).toContain("확인할 칸 1개: 납품 날짜");
    expect(button("물품 구입 기안 전체 내용 보기")?.textContent).toBe("구입 목적");
  });

  it("줄이 있으면 셋만 보이고, 누른 줄은 펼쳐지고, 나머지는 「더」로 연다", () => {
    const rows = ["가", "나", "다", "라", "마"].map((name) => ({ id: name, name, text: `${name}의 글` }));
    mount(shell({}, { rows, moreLabel: (n) => `${n}명 더` }));
    const shown = () => Array.from(container.querySelectorAll("li")).map((li) => li.querySelector("button")!.textContent);
    expect(shown()).toEqual(["가가의 글", "나나의 글", "다다의 글"]);
    const first = container.querySelector("li button")! as HTMLButtonElement;
    act(() => first.click());
    expect(first.getAttribute("aria-expanded")).toBe("true");
    act(() => button("2명 더")!.click());
    expect(shown()).toHaveLength(5);
    expect(button("2명 더")).toBeUndefined();
  });

  it("줄마다 그 글만 복사한다", async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    mount(shell({}, { rows: [{ id: "1", name: "김하늘", text: "탐구를 잘함" }, { id: "2", name: "이바다", text: "발표를 잘함" }] }));
    await act(async () => button("이바다 글 복사")!.click());
    expect(writeText).toHaveBeenCalledWith("발표를 잘함");
    expect(button("복사했어요")).toBeDefined();
  });

  it("넣기는 머리에 하나, 나머지는 ⋯ 메뉴에 한 순서로 모인다", () => {
    mount(shell());
    expect(button("양식에 넣기")).toBeDefined();
    expect(button("크게 보기")).toBeUndefined();
    expect(button("PDF 받기")).toBeUndefined();
    expect(openMenu()).toEqual(["전체 내용 보기", "내용 복사", "PDF로 받기", "표(CSV)로 받기"]);
  });

  it("대화가 내려 준 넣기가 있으면 그 단추 하나만 보이고 버리기는 메뉴 끝에 붉게", () => {
    const primary = jest.fn();
    const discard = jest.fn();
    mount(shell({ primary: { label: "넣기", onClick: primary }, discard, revise: jest.fn() }));
    expect(button("양식에 넣기")).toBeUndefined();
    act(() => button("넣기")!.click());
    expect(primary).toHaveBeenCalledTimes(1);
    const items = openMenu();
    expect(items.slice(-2)).toEqual(["고쳐 달라고 하기", "이 초안 버리기"]);
    const last = Array.from(document.querySelectorAll("[role='menuitem']")).pop()!;
    expect(last.className).toContain("menuItemDanger");
    act(() => (last as HTMLButtonElement).click());
    expect(discard).toHaveBeenCalledTimes(1);
  });

  it("넣은 뒤에는 한 줄로 접히고 되돌리기가 보이며 버리기는 없다", () => {
    const onUndo = jest.fn();
    mount(shell({ done: { text: "양식에 넣었어요 · 3칸 · 제출은 양식에서", onUndo }, discard: jest.fn() }));
    expect(container.textContent).toContain("양식에 넣었어요 · 3칸 · 제출은 양식에서");
    expect(container.querySelector("section")).toBeNull();
    expect(button("양식에 넣기")).toBeUndefined();
    act(() => button("되돌리기")!.click());
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(openMenu()).not.toContain("이 초안 버리기");
  });

  it("마크다운·원본이 있으면 메뉴에 그 항목도 생긴다", () => {
    mount(shell({}, { download: { filename: "기안", text: "# 기안" }, source: <pre>원본</pre>, menu: undefined }));
    expect(openMenu()).toEqual(["전체 내용 보기", "내용 복사", "PDF로 받기", "마크다운으로 받기", "원본 보기"]);
  });
});
