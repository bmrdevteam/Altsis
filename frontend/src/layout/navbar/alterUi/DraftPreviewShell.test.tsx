import { ReactElement, act } from "react";
import { createRoot, Root } from "react-dom/client";
import DraftPreviewShell from "./DraftPreviewShell";
import { SideViewContext, useSideHost } from "./sideView";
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

const openView = () => act(() => button("물품 구입 기안 전체 내용 보기")!.click());
const view = () => document.querySelector("[role='dialog']");

describe("초안 카드(새 Alter)", () => {
  it("카드에는 이름과 한 줄만 있고, 누르면 내용이 열린다", () => {
    mount(shell({}, { checks: ["납품 날짜", "값"] }));
    const card = container.querySelector("section")!;
    expect(card.getAttribute("aria-label")).toBe("물품 구입 기안");
    expect(card.textContent).toContain("4칸 중 3칸 채움 · 아직 넣지 않음 · 확인할 것 2");
    expect(card.textContent).toContain("확인할 칸 1개: 납품 날짜");
    expect(card.textContent).not.toContain("값");
    expect(view()).toBeNull();
    openView();
    expect(view()!.textContent).toContain("구입 목적");
    expect(Array.from(view()!.querySelectorAll("li")).map((li) => li.textContent)).toEqual(["납품 날짜", "값"]);
    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(view()).toBeNull();
  });

  it("옆 칸이 있으면 그 자리에 하나만 열리고, 카드가 사라지면 칸도 비운다", () => {
    const Panel = ({ names }: { names: string[] }) => {
      const side = useSideHost();
      return (
        <SideViewContext.Provider value={side.value}>
          {names.map((name) => (
            <DraftPreviewShell key={name} title={name}>
              <p>{`${name}의 글`}</p>
            </DraftPreviewShell>
          ))}
          <aside ref={side.setHost} data-busy={side.busy} />
        </SideViewContext.Provider>
      );
    };
    const aside = () => container.querySelector("aside")!;
    mount(<Panel names={["가", "나"]} />);
    act(() => button("가 전체 내용 보기")!.click());
    act(() => button("나 전체 내용 보기")!.click());
    expect(aside().textContent).toContain("나의 글");
    expect(aside().textContent).not.toContain("가의 글");
    expect(view()).toBeNull();
    mount(<Panel names={["가"]} />);
    expect(aside().dataset.busy).toBe("false");
    expect(aside().textContent).toBe("");
  });

  it("검색 결과처럼 대화에서 바로 볼 것은 카드 안에 미리 보인다", () => {
    mount(shell({}, { preview: true }));
    const shown = Array.from(container.querySelectorAll("[aria-hidden]")).map((el) => el.textContent);
    expect(shown).toContain("구입 목적");
  });

  it("연 내용은 줄을 모두 보이고 줄마다 그 글만 복사한다", async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    mount(shell({}, { rows: ["김하늘", "이바다", "박구름", "최여름"].map((name) => ({ id: name, name, text: `${name}의 글` })) }));
    openView();
    expect(view()!.querySelectorAll("li")).toHaveLength(4);
    await act(async () => button("이바다 글 복사")!.click());
    expect(writeText).toHaveBeenCalledWith("이바다의 글");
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

  it("넣은 뒤에는 같은 자리에서 한 일과 되돌리기가 보이며 버리기는 없다", () => {
    const onUndo = jest.fn();
    mount(shell({ done: { text: "양식에 넣었어요 · 3칸 · 제출은 양식에서", onUndo }, discard: jest.fn() }));
    expect(container.textContent).toContain("양식에 넣었어요 · 3칸 · 제출은 양식에서");
    expect(container.textContent).not.toContain("확인할 칸 1개");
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
