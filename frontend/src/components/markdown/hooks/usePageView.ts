import { useCallback, useEffect, useState } from "react";
import type { Editor } from "@tiptap/react";

/** 쪽 보기를 켰는지 기억하는 곳. 브라우저마다 따로 기억한다. */
export const PAGE_VIEW_STORAGE_KEY = "altsis.editor.pageView";
/** 켜진 동안 편집기 뿌리 요소에 붙는 표시(markdown.module.scss가 본다). */
export const PAGE_VIEW_ATTR = "data-page-view";

const readStored = (): boolean => {
  try {
    return window.localStorage.getItem(PAGE_VIEW_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
};

const store = (on: boolean) => {
  try {
    if (on) window.localStorage.setItem(PAGE_VIEW_STORAGE_KEY, "1");
    else window.localStorage.removeItem(PAGE_VIEW_STORAGE_KEY);
  } catch {
    // 저장소를 못 쓰는 브라우저에서는 이번 화면에서만 켠다.
  }
};

/**
 * 쪽 보기: 편집 면을 종이(A4) 너비와 여백으로 보인다.
 * 문서나 저장 문자열은 건드리지 않고 편집기 뿌리 요소에 표시만 붙인다.
 */
export const usePageView = (editor: Editor) => {
  const [pageView, setPageView] = useState(readStored);

  useEffect(() => {
    if (editor.isDestroyed) return;
    const root = editor.view.dom.closest("[data-editor-root]");
    if (!root) return;
    if (pageView) root.setAttribute(PAGE_VIEW_ATTR, "");
    else root.removeAttribute(PAGE_VIEW_ATTR);
    return () => root.removeAttribute(PAGE_VIEW_ATTR);
  }, [editor, pageView]);

  const togglePageView = useCallback(() => {
    setPageView((on) => {
      store(!on);
      return !on;
    });
  }, []);

  return { pageView, togglePageView };
};
