import { useRef, useState } from "react";
import i18n from "i18n";
import useAPIv2 from "hooks/useAPIv2";
import useSheetFileAPI from "hooks/useSheetFileAPI";
import { bookOfTables, isBlankBook, TBook } from "components/sheetBook/book";
import { bookFromBytes, bookToFile, xlsxName } from "components/sheetBook/bookFile";
import { bookText, tablesOfMarkdown } from "components/sheetBook/cellText";
import type { TEditorMode } from "components/sheetBook/editorModes";
import type { TSheetEditorHandle } from "components/sheetBook/SheetEditor";
import type { TPost, TPostAttachment, TPostSource } from "types/post";
import type { TDocStart } from "./docStart";

/** 시트 칸에 연 것: 이미 읽은 책이거나, 받아서 읽을 파일 */
export type TOpenedSheet = { book: TBook } | { key: string; load: () => Promise<ArrayBuffer> };

const sheetName = () => i18n.t("editor:sheet.defaultName");
const bookOfMarkdown = (markdown: string) => bookOfTables(tablesOfMarkdown(markdown, sheetName()), sheetName());

const openedOf = (start: TDocStart): TOpenedSheet => {
  const file = start.importedFile;
  if (file) return { key: file.name, load: () => file.arrayBuffer() };
  return { book: bookOfMarkdown(start.importedMarkdown || "") };
};

type Saved = { file: TPostAttachment; content: string };

/**
 * 문서 쓰기 화면의 모드와 시트. 시트로 만든 글은 엑셀 파일이 원본(docSource)이고, 본문에는 거기서 뽑은 글을 함께 저장한다.
 * 저장할 때마다 새 파일을 올린다 — 저장이 막히거나 충돌해도 이미 저장된 글의 파일은 그대로다.
 */
const usePostSheet = (start: TDocStart, onEdit: () => void) => {
  const { PostAPI } = useAPIv2();
  const { RPostSource } = useSheetFileAPI();
  const [mode, setMode] = useState<TEditorMode>(start.importedMode ?? "document");
  const [opened, setOpened] = useState<TOpenedSheet | null>(() => (mode === "sheet" ? openedOf(start) : null));
  const editor = useRef<TSheetEditorHandle>(null);
  const saved = useRef<Saved | null>(null);
  /** 고칠 때마다 오른다. 저장하는 사이에 또 고쳤는지 견준다. */
  const edits = useRef(0);
  const savedEdits = useRef(0);
  const hasStart = useRef(!!(start.importedFile || (mode === "sheet" && start.importedMarkdown)));

  const markEdited = () => {
    edits.current += 1;
    onEdit();
  };

  /** 불러온 글이 시트면 시트로 연다. 화면의 첨부 목록에서는 원본 파일을 뺀다. */
  const load = (post: TPost): TPostAttachment[] => {
    const all = post.attachments || [];
    const file = post.docSource?.mode === "sheet" && all.find((item) => item.key === post.docSource?.key);
    if (!file) return all;
    saved.current = { file, content: post.content };
    setMode("sheet");
    setOpened({ key: String(file.key), load: () => RPostSource(post._id) });
    return all.filter((item) => item !== file);
  };

  /** 지금 시트의 책. 고치는 칸이 없으면(좁은 화면·여는 중) 연 것 그대로. 읽지 못하는 파일이면 null */
  const read = async (): Promise<TBook | null> => {
    if (editor.current) return editor.current.read();
    if (!opened) return null;
    if ("book" in opened) return opened.book;
    try {
      return await bookFromBytes(await opened.load());
    } catch (error) {
      console.error(error);
      return null;
    }
  };

  /** 저장할 값. 고치지 않았으면 저장된 파일을 그대로 쓴다. 읽지 못하는 파일이면 null */
  const pack = async (title: string) => {
    const at = edits.current;
    let next = saved.current;
    if (!next || at !== savedEdits.current) {
      const book = await read();
      if (!book) return null;
      const data = new FormData();
      data.append("file", await bookToFile(book, xlsxName(title, i18n.t("editor:mode.sheet"))));
      const { fileName, fileSize, key, mimeType, url } = await PostAPI.CUploadPostFile({ data });
      next = { file: { type: "file", fileName, fileSize, key, mimeType, url }, content: bookText(book) };
    }
    const { file, content } = next;
    const docSource: TPostSource = { mode: "sheet", key: String(file.key) };
    return {
      content,
      file,
      docSource,
      /** 저장이 끝났다 */
      commit: () => {
        saved.current = { file, content };
        savedEdits.current = at;
        hasStart.current = false;
        if (edits.current !== at) onEdit();
      },
    };
  };

  /** 새 문서에서 시트로. 쓰던 시트가 있으면 이어서 연다. */
  const showSheet = (markdown?: string) => {
    if (markdown !== undefined || !opened) {
      hasStart.current = !!markdown;
      edits.current = 0;
      setOpened({ book: bookOfMarkdown(markdown || "") });
    }
    setMode("sheet");
  };

  /** 새 문서에서 글로. 쓰던 시트는 들고 있는다. */
  const showDocument = async () => {
    const book = await read();
    if (book) setOpened({ book });
    setMode("document");
  };

  return {
    mode,
    opened,
    editor,
    markEdited,
    load,
    pack,
    showSheet,
    showDocument,
    /** 저장하지 않은 시트 내용이 있는가(새 문서) */
    hasUnsaved: () => mode === "sheet" && (hasStart.current || edits.current !== savedEdits.current),
    /** 시트를 글로. 빈 시트면 빈 글, 읽지 못하는 파일이면 null */
    readText: async () => {
      const book = await read();
      return book && (isBlankBook(book) ? "" : bookText(book));
    },
  };
};

export default usePostSheet;
