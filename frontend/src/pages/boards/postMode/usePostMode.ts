import { useRef, useState } from "react";
import useAPIv2 from "hooks/useAPIv2";
import useSourceFileAPI from "hooks/useSourceFileAPI";
import { isSourceMode, TEditorMode, TSourceMode } from "components/editorModes/editorModes";
import type { TSourceHandle } from "components/editorModes/SourceEditor";
import { findLost, TLostPart } from "components/drive/file/lostParts";
import { SOURCES, sourceDraft, sourceText, TSourceContent } from "components/editorModes/sources";
import type { TPost, TPostAttachment, TPostSource } from "types/post";
import type { TDocStart } from "./docStart";

/** 고치는 칸에 연 것: 이미 읽은 원본이거나, 받아서 읽을 파일 */
export type TOpenedSource = { content: TSourceContent } | { key: string; load: () => Promise<ArrayBuffer> };

type TState = { mode: TEditorMode; opened: Partial<Record<TSourceMode, TOpenedSource>> };

const openedOf = (mode: TSourceMode, start: TDocStart): TOpenedSource => {
  const file = start.importedFile;
  if (file) return { key: file.name, load: () => file.arrayBuffer() };
  return { content: SOURCES[mode].fromText(start.importedMarkdown || "") };
};

type Saved = { file: TPostAttachment; content: string };

/**
 * 문서 쓰기 화면의 모드. 시트·발표·홈페이지로 만든 글은 파일이 원본(docSource)이고, 본문에는 거기서 뽑은 글을 함께 저장한다.
 * 저장할 때마다 새 파일을 올린다 — 저장이 막히거나 충돌해도 이미 저장된 글의 파일은 그대로다.
 */
const usePostMode = (start: TDocStart, onEdit: () => void) => {
  const { PostAPI } = useAPIv2();
  const { RPostSource } = useSourceFileAPI();
  const [{ mode, opened }, setState] = useState<TState>(() => {
    const first = start.importedMode ?? "document";
    return { mode: first, opened: isSourceMode(first) ? { [first]: openedOf(first, start) } : {} };
  });
  const source = isSourceMode(mode) ? mode : null;
  /** 연 파일에서, 고쳐 저장하면 사라지는 것. 고치기 전에 한 번 알린다. */
  const [losing, setLosing] = useState<TLostPart[]>([]);
  const checked = useRef(new Set<string>());
  const editor = useRef<TSourceHandle>(null);
  const saved = useRef<Saved | null>(null);
  /** 고칠 때마다 오른다. 저장하는 사이에 또 고쳤는지 견준다. */
  const edits = useRef(0);
  const savedEdits = useRef(0);
  /** 저장하지 않은 내용이 있는 모드 */
  const unsaved = useRef(new Set<TEditorMode>(start.importedFile || (source && start.importedMarkdown) ? [mode] : []));

  const markEdited = () => {
    edits.current += 1;
    unsaved.current.add(mode);
    onEdit();
  };

  /** 고치는 칸에 열 파일을 받으면서 사라지는 것이 있는지 본다 */
  const openFile = async (of: TSourceMode, file: { key: string; load: () => Promise<ArrayBuffer> }) => {
    const bytes = await file.load();
    if (!checked.current.has(file.key)) {
      checked.current.add(file.key);
      const parts = await findLost(of, bytes);
      if (parts.length) setLosing(parts);
    }
    return bytes;
  };

  /** 불러온 글의 원본이 파일이면 그 모드로 연다. 화면의 첨부 목록에서는 원본 파일을 뺀다. */
  const load = (post: TPost): TPostAttachment[] => {
    const all = post.attachments || [];
    const next = post.docSource?.mode;
    const file = isSourceMode(next) && all.find((item) => item.key === post.docSource?.key);
    if (!isSourceMode(next) || !file) return all;
    saved.current = { file, content: post.content };
    setState({ mode: next, opened: { [next]: { key: String(file.key), load: () => RPostSource(post._id) } } });
    return all.filter((item) => item !== file);
  };

  /** 지금 원본. 고치는 칸이 없으면(좁은 화면·여는 중) 연 것 그대로. 읽지 못하는 파일이면 null */
  const read = async (): Promise<TSourceContent | null> => {
    if (editor.current) return editor.current.read();
    const held = source && opened[source];
    if (!source || !held) return null;
    if ("content" in held) return held.content;
    try {
      return await SOURCES[source].fromBytes(await held.load());
    } catch (error) {
      console.error(error);
      return null;
    }
  };

  /** 쓰던 것을 멈추지 않고 본 지금 원본. 고치는 칸이 열려 있지 않으면 null */
  const peek = async () => (await (editor.current?.peek?.() ?? editor.current?.read())) ?? null;

  /** 이 기기에 남아 있던 원본으로 이어서 쓴다 */
  const restore = (to: TSourceMode, content: TSourceContent) => {
    edits.current += 1;
    unsaved.current.add(to);
    onEdit();
    setState((now) => ({ mode: to, opened: { ...now.opened, [to]: { content } } }));
  };

  /** 이 내용으로 바꾼다. 다른 모드에 쓰던 것은 들고 있어 돌아갈 수 있다. */
  const replace = async (to: TSourceMode, content: TSourceContent) => {
    const now = source && source !== to ? await read() : null;
    edits.current += 1;
    unsaved.current.add(to);
    onEdit();
    setState({ mode: to, opened: { ...opened, ...(source && now !== null ? { [source]: { content: now } } : {}), [to]: { content } } });
  };

  /** 저장할 값. 고치지 않았으면 저장된 파일을 그대로 쓴다. 읽지 못하는 파일이면 null */
  const pack = async (title: string) => {
    if (!source) return null;
    const at = edits.current;
    let next = saved.current;
    if (!next || at !== savedEdits.current) {
      const now = await read();
      if (now === null) return null;
      const data = new FormData();
      data.append("file", await SOURCES[source].toFile(now, title));
      const { fileName, fileSize, key, mimeType, url } = await PostAPI.CUploadPostFile({ data });
      next = { file: { type: "file", fileName, fileSize, key, mimeType, url }, content: SOURCES[source].toText(now) };
    }
    const { file, content } = next;
    const docSource: TPostSource = { mode: source, key: String(file.key) };
    return {
      content,
      file,
      docSource,
      /** 저장이 끝났다 */
      commit: () => {
        saved.current = { file, content };
        savedEdits.current = at;
        if (edits.current === at) unsaved.current.clear();
        else onEdit();
      },
    };
  };

  /**
   * 저장하지 않은 문서에서 모드를 바꾼다. 쓰던 원본은 들고 있어, 돌아오면 이어서 쓴다.
   * @param text 있으면 이 글로 새로 시작한다
   */
  const show = async (next: TEditorMode, text?: string) => {
    const now = await read();
    const start =
      isSourceMode(next) && (text !== undefined || !opened[next]) ? { [next]: { content: SOURCES[next].fromText(text || "") } } : {};
    if (text) unsaved.current.add(next);
    setState({ mode: next, opened: { ...opened, ...(source && now !== null ? { [source]: { content: now } } : {}), ...start } });
  };

  return {
    mode,
    /** 원본이 파일인 모드. 문서면 null */
    source,
    /** 지금 모드에 연 것 */
    opened: (source && opened[source]) || null,
    openFile,
    losing,
    acceptLoss: () => setLosing([]),
    peek,
    restore,
    replace,
    /** 읽지 못하는 파일일 때의 글(editor 사전의 열쇠) */
    unreadable: SOURCES[source ?? "sheet"].unreadable,
    /** 그 모드에 쓰던 것이 있는가 */
    canReturn: (to: TSourceMode) => !!opened[to] && unsaved.current.has(to),
    editor,
    edits,
    markEdited,
    load,
    pack,
    show,
    /** 저장하지 않은 원본이 있는 지금 모드. 없으면 null */
    unsavedMode: () => (source && unsaved.current.has(source) ? source : null),
    /** 어느 모드에든 저장하지 않은 원본이 있는가. 시트를 쓰다 빈 문서로 바꿔 둔 것도 센다. */
    hasUnsaved: () => Array.from(unsaved.current).some(isSourceMode),
    /** 원본을 다른 모드로 옮길 글로. 빈 원본이면 빈 글, 읽지 못하는 파일이면 null */
    readText: async () => {
      const now = await read();
      return source && now !== null ? sourceDraft(source, now) : null;
    },
    /** 원본에 쓰인 글만(그림 없이). Alter가 읽는다. 읽지 못하는 파일이면 null */
    plainText: async () => {
      const now = await read();
      return source && now !== null ? sourceText(source, now) : null;
    },
  };
};

export default usePostMode;
