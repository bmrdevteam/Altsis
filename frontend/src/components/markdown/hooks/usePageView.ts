import { useCallback, useEffect, useState } from "react";
import type { Editor } from "@tiptap/react";
import { cssText, pageSize } from "utils/pageSetup";
import { PAGE_FLOW, pageFlow } from "../extensions/pageFlow";
import { documentPageSetup } from "../extensions/pageNodes";

/** 쪽 보기를 켰는지 기억하는 곳. 브라우저마다 따로 기억한다. */
export const PAGE_VIEW_STORAGE_KEY = "altsis.editor.pageView";
/** 켜진 동안 편집기 뿌리 요소에 붙는 표시(markdown.module.scss가 본다). */
export const PAGE_VIEW_ATTR = "data-page-view";

/** 저장해 둔 선택. 고른 적이 없으면 null. */
const readStored = (): boolean | null => {
  try {
    const value = window.localStorage.getItem(PAGE_VIEW_STORAGE_KEY);
    return value === "1" ? true : value === "0" ? false : null;
  } catch {
    return null;
  }
};

const store = (on: boolean) => {
  try {
    window.localStorage.setItem(PAGE_VIEW_STORAGE_KEY, on ? "1" : "0");
  } catch {
    // 저장소를 못 쓰는 브라우저에서는 이번 화면에서만 바꾼다.
  }
};

/**
 * 쪽 보기: 편집 면을 종이(A4)로 보이고, 글을 종이마다 나눈다(extensions/pageFlow.ts).
 * 문서나 저장 문자열은 건드리지 않는다.
 * @param documentEditor 문서 한 편을 쓰는 편집기인가(보드 글쓰기 등)
 */
export const usePageView = (editor: Editor, documentEditor = false) => {
  // 문서 한 편을 쓰는 편집기는 쪽 보기가 기본이고, 끄거나 켠 것을 기억한다.
  // 그 밖의 작은 편집기(응답 칸 등)는 기본이 꺼짐이고 기억하지 않는다(종이 한 장 높이가 되면 안 된다).
  const [pageView, setPageView] = useState(
    () => documentEditor && (readStored() ?? true)
  );

  useEffect(() => {
    if (editor.isDestroyed) return;
    const root = editor.view.dom.closest("[data-editor-root]");
    if (!(root instanceof HTMLElement)) return;
    if (!pageView) {
      root.removeAttribute(PAGE_VIEW_ATTR);
      return;
    }
    root.setAttribute(PAGE_VIEW_ATTR, "");
    const shape = () => {
      const setup = documentPageSetup(editor.state.doc);
      const { width, height, top, side, body } = pageSize(setup);
      Object.entries({ width, height, top, side, body }).forEach(([name, mm]) => root.style.setProperty(`--page-${name}`, `${mm}mm`));
      root.style.setProperty("--page-header", cssText(setup.header));
    };
    shape();
    const refresh = ({ transaction }: { transaction: { docChanged: boolean } }) => transaction.docChanged && shape();
    editor.on("transaction", refresh);
    editor.registerPlugin(pageFlow());
    return () => {
      editor.off("transaction", refresh);
      if (!editor.isDestroyed) editor.unregisterPlugin(PAGE_FLOW);
      root.removeAttribute(PAGE_VIEW_ATTR);
    };
  }, [editor, pageView]);

  const togglePageView = useCallback(() => {
    setPageView((on) => {
      if (documentEditor) store(!on);
      return !on;
    });
  }, [documentEditor]);

  return { pageView, togglePageView };
};
