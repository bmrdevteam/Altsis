import { act, fireEvent, render, screen } from "@testing-library/react";
import { useEffect, useRef } from "react";
import type { TSourceHandle } from "components/editorModes/SourceEditor";
import type { TSourceMode } from "components/editorModes/editorModes";
import { sitePage } from "components/sitePage/sitePage";
import { AlterProvider, useAlter } from "contexts/alterContext";
import useFieldAlter from "./useFieldAlter";

jest.mock("hooks/usePictureAPI", () => {
  const api = { RPicture: jest.fn() };
  return { __esModule: true, default: () => api };
});

const inserted = jest.fn();
let alter: ReturnType<typeof useAlter>;

const Page = () => {
  alter = useAlter();
  const { registerPageContext } = alter;
  useEffect(() => registerPageContext({ pageType: "form-response", label: "보고서", suggestedSkills: ["form-response-draft", "chat"] }), [registerPageContext]);
  return null;
};
const Field = ({ mode, label, modal }: { mode: TSourceMode; label: string; modal?: boolean }) => {
  const box = useRef<HTMLDivElement>(null);
  const editor = useRef<TSourceHandle>({
    read: async () => "",
    deckView: () => ({ key: label } as any),
    insertDraft: async (draft) => inserted(label, draft) ?? ({ count: 1 } as any),
    view: () => ({ name: label } as any),
    insertSheetDraft: async (draft) => inserted(label, draft) ?? ({ count: 1 } as any),
    html: () => sitePage("<section><h1>안내</h1></section>"),
    rewrite: (html) => inserted(label, html) ?? (() => true),
  });
  useFieldAlter({ mode, editor, label, ...(!modal && { box }) });
  return (
    <div ref={box}>
      <button>{label}</button>
    </div>
  );
};
const show = (fields: JSX.Element) =>
  render(
    <AlterProvider>
      <nav data-alter-skip="">
        <button>Alter 열기</button>
      </nav>
      <Page />
      <input aria-label="제목" />
      {fields}
    </AlterProvider>
  );
const press = (name: string) => fireEvent.pointerDown(screen.getByRole("button", { name }));

beforeEach(() => inserted.mockReset());

test("쓰던 칸에 초안이 들어가고, Alter를 눌러도 그 칸이 이어진다", async () => {
  show(
    <>
      <Field mode="slides" label="발표" />
      <Field mode="sheet" label="예산표" />
    </>
  );
  expect(alter.pageContext?.openSource).toMatchObject({ label: "발표", focused: false });
  press("예산표");
  press("Alter 열기");
  expect(alter.pageContext?.openSource).toMatchObject({ label: "예산표", skill: "sheet-draft", focused: true });
  expect(alter.pageContext?.applyDeckDraft).toBeUndefined();
  expect(alter.pageContext?.getSheetView?.()).toEqual({ name: "예산표" });
  await act(async () => void (await alter.pageContext?.applySheetDraft?.({ title: "예산" } as any)));
  expect(inserted).toHaveBeenCalledWith("예산표", { title: "예산" });
});

test("다른 칸으로 옮기면 쓰는 중이 아니게 되고, 넣는 길은 남는다", () => {
  show(<Field mode="slides" label="발표" />);
  press("발표");
  fireEvent.focusIn(screen.getByLabelText("제목"));
  expect(alter.pageContext?.openSource).toMatchObject({ label: "발표", focused: false });
  expect(alter.pageContext?.suggestedSkills).toEqual(["form-response-draft", "deck-draft", "chat"]);
});

test("창에서 고치면 여는 때부터 쓰는 칸이고, 닫으면 사라진다", () => {
  const { rerender } = show(<Field mode="slides" label="템플릿" modal />);
  expect(alter.pageContext?.openSource).toMatchObject({ label: "템플릿", focused: true });
  rerender(
    <AlterProvider>
      <Page />
    </AlterProvider>
  );
  expect(alter.pageContext?.openSource).toBeUndefined();
});

test("홈페이지 칸에도 초안이 들어가고 되돌릴 수 있다", async () => {
  show(
    <>
      <Field mode="slides" label="발표" />
      <Field mode="site" label="홈페이지" />
    </>
  );
  press("홈페이지");
  expect(alter.pageContext?.openSource).toMatchObject({ label: "홈페이지", skill: "site-draft", focused: true });
  expect(alter.pageContext?.getSiteView?.()).toMatchObject({ foreign: false, view: { sections: [{ lines: ["안내"] }] } });
  const site = { name: "과학 축제", menu: [], foot: "", blocks: [{ kind: "hero", kicker: "", title: "과학 축제", text: "" }] };
  let placed: any;
  await act(async () => void (placed = await alter.pageContext?.applySiteDraft?.({ title: "과학 축제", look: "indigo", site } as any)));
  expect(inserted).toHaveBeenCalledWith("홈페이지", expect.stringContaining("과학 축제"));
  expect(placed.undo()).toBe(true);
});
