/**
 * 고친 내용을 저장하는 흐름: 저장, 다른 사람이 먼저 저장했을 때, 저장하지 못했을 때, 닫힐 때 이 기기에 남기기.
 * 저장이 끝나기 전에 더 고친 것은 저장한 것으로 치지 않는다.
 */
import { RefObject, useCallback, useEffect, useRef, useState } from "react";
import { DriveAPI } from "hooks/useDriveAPI";
import { TDriveItem } from "types/drive";
import { EDIT_LIMIT_BYTES, TFileMode } from "../driveKinds";
import { reasonText } from "../driveView";
import { dropDraft, storeDraft } from "./drafts";
import { fileOfContent, TContent } from "./fileContent";
import type { TConflict } from "./fileDialogs";
import type { TFileHandle } from "./FileEditor";
import { sendContentThumb } from "./thumbs";
import { touch } from "./untouched";
import type { TEditStart } from "./useEditStart";

const DRAFT_EVERY_MS = 30000;

export const codeOf = (err: unknown): string | undefined =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message;

type Args = {
  item: TDriveItem;
  mode: TFileMode;
  userId: string;
  start: TEditStart;
  editor: RefObject<TFileHandle>;
  onSaved: (item: TDriveItem, content: TContent) => void;
  /** 작은 그림이 바뀌었다 */
  onThumb: () => void;
};

const useFileSave = ({ item, mode, userId, start, editor, onSaved, onThumb }: Args) => {
  const [state, setState] = useState<"clean" | "dirty" | "saving">(start.dirty ? "dirty" : "clean");
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [conflict, setConflict] = useState<TConflict | null>(null);
  const [failed, setFailed] = useState("");
  const base = useRef(start.base);
  const lost = useRef(start.lost);
  const dirty = useRef(start.dirty);
  const edits = useRef(0);
  const drafted = useRef(0);
  /** 저장된 것과 같았던 때의 edits. 기기에 남은 것을 이어 고치면 그런 때가 없다 */
  const settled = useRef(start.dirty ? -1 : 0);
  const saving = useRef(false);
  /** 다른 저장 위에 덮는 중이다. 그 저장은 버전 기록에 따로 남긴다. */
  const over = useRef(false);

  const markEdited = useCallback(() => {
    edits.current += 1;
    dirty.current = true;
    if (!saving.current) setState("dirty");
  }, []);

  const keep = useCallback(
    async (content: TContent) => {
      const file = await fileOfContent(mode, content, item.name);
      await storeDraft(userId, item.id, { bytes: await file.arrayBuffer(), version: base.current, lost: lost.current });
    },
    [mode, item.id, item.name, userId],
  );

  useEffect(() => {
    const timer = window.setInterval(async () => {
      if (!dirty.current || saving.current || drafted.current === edits.current || !editor.current) return;
      drafted.current = edits.current;
      try {
        // 치던 칸이 닫히지 않게, 멈추지 않고 볼 수 있는 편집기는 본다
        const content = await (editor.current.source?.()?.peek?.() ?? editor.current.read());
        if (dirty.current) await keep(content);
      } catch (error) {
        console.warn("DRIVE_DRAFT", error);
      }
    }, DRAFT_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [editor, keep]);

  // 저장하지 않고 나가면 고친 것이 이 기기에 남는다(onClose). 이어서 고칠 파일이 있어야 한다.
  useEffect(
    () => () => {
      if (dirty.current) touch(item.id);
    },
    [item.id],
  );

  const isDirty = useCallback(() => dirty.current, []);
  /** 저장하지 않은 것을 버린다 */
  const forget = async () => {
    dirty.current = false;
    await dropDraft(userId, item.id);
  };
  /** 치던 글을 버려 고친 것 count개가 없던 일이 됐다. 남은 것이 없으면 고치지 않은 것과 같다 */
  const takeBack = (count: number) => {
    edits.current -= count;
    drafted.current = -1;
    if (edits.current !== settled.current) return;
    forget().catch((error) => console.warn("DRIVE_DRAFT", error));
    if (!saving.current) setState("clean");
  };
  const currentFile = async () => {
    if (!editor.current) throw new Error("EDITOR_NOT_READY");
    const content = await editor.current.read();
    // 읽으면서 치던 글을 마치면 그것도 고친 것으로 센다. 여기까지가 이 파일에 든 것이다.
    const at = edits.current;
    return { at, content, file: await fileOfContent(mode, content, item.name) };
  };

  const fail = async (err: unknown) => {
    const code = codeOf(err);
    if (code !== "DRIVE_CHANGED") {
      if (!code) console.error(err);
      setFailed(reasonText(code ?? "DRIVE_SAVE_LOST"));
      return;
    }
    try {
      const { item: now } = await DriveAPI.RItem(item.id);
      setConflict({ version: now.version ?? "", byName: now.modifiedByName, at: now.modifiedAt });
    } catch (again) {
      setFailed(reasonText(codeOf(again) ?? "DRIVE_SAVE_LOST"));
    }
  };

  const save = async (): Promise<boolean> => {
    if (saving.current) return false;
    // 고친 것이 없는데 저장하면 빈 새 버전이 생기고, 함께 고치던 사람이 충돌을 만난다
    if (!dirty.current) return true;
    saving.current = true;
    touch(item.id);
    setState("saving");
    try {
      const { at, content, file } = await currentFile();
      if (file.size > EDIT_LIMIT_BYTES) {
        setFailed(reasonText("DRIVE_EDIT_TOO_BIG"));
        return false;
      }
      const next = await DriveAPI.UContent(item.id, file, { base: base.current, lost: lost.current, over: over.current });
      over.current = false;
      base.current = next.version ?? "";
      lost.current = [];
      settled.current = at;
      if (edits.current === at) await forget();
      setSavedAt(new Date(next.modifiedAt));
      onSaved(next, content);
      sendContentThumb(next, mode, content).then(onThumb);
      return !dirty.current;
    } catch (err) {
      await fail(err);
      return false;
    } finally {
      saving.current = false;
      setState(dirty.current ? "dirty" : "clean");
    }
  };

  return {
    state,
    savedAt,
    isDirty,
    edits,
    markEdited,
    takeBack,
    save,
    forget,
    currentFile,
    conflict,
    closeConflict: () => setConflict(null),
    /** 먼저 저장된 것 위에 저장한다. 그것은 버전 기록에 남는다. */
    saveOver: () => {
      if (!conflict) return;
      base.current = conflict.version;
      over.current = true;
      setConflict(null);
      save();
    },
    failed,
    fail,
    closeFailed: () => setFailed(""),
    /** 고치는 칸이 사라질 때 */
    onClose: (content: TContent) => {
      if (dirty.current) keep(content).catch((error) => console.warn("DRIVE_DRAFT", error));
    },
  };
};

export default useFileSave;
