import { useMemo, useRef } from "react";
import useAPIv2 from "hooks/useAPIv2";
import i18n from "i18n";
import type { TBook } from "components/sheetBook/book";
import { bookToFile, xlsxName } from "components/sheetBook/bookFile";
import { bookText } from "components/sheetBook/cellText";
import type { TEditorMode } from "components/sheetBook/editorModes";
import type { TAltFormField, TFormFileAttachment } from "types/altForm";

/** 에디터 칸의 답. 파일 칸의 답과 같은 모양에 어느 에디터로 만들었는지와 글 사본을 더했다. */
export type TEditorAnswer = TFormFileAttachment & { editor: TEditorMode; text?: string };

export const editorAnswerOf = (value: unknown): TEditorAnswer | null =>
  (Array.isArray(value) ? value : []).find((item) => item?.key && item?.editor) ?? null;

/** 쓰는 중인 답 하나. 칸이 사라졌다 다시 나와도(조건 표시) 이어서 쓸 수 있게 화면 밖에 둔다. */
export type TAnswerDraft = {
  id: number;
  /** 이 답이 시작한 저장본의 파일 키(없으면 빈 글) */
  startKey: string;
  /** 이 답으로 저장한 파일 키들. 저장해서 바뀐 값은 남의 값이 아니다. */
  ownKeys: string[];
  mode: TEditorMode;
  book?: TBook;
  /** 열려 있는 시트를 읽는다 */
  readBook?: () => Promise<TBook>;
  text?: string;
  edits: Record<TEditorMode, number>;
  saved: Record<TEditorMode, number>;
};

/** 글 사본의 상한. 응답 목록에 함께 실리므로 짧게 둔다. */
const MAX_COPY = 5000;

const isEdited = (draft: TAnswerDraft, mode: TEditorMode) => draft.edits[mode] !== draft.saved[mode];

/** 낼 모드: 지금 연 것. 연 것은 손대지 않고 다른 것만 썼으면 쓴 것. */
const modeToSave = (draft: TAnswerDraft): TEditorMode | null => {
  if (isEdited(draft, draft.mode)) return draft.mode;
  const other: TEditorMode = draft.mode === "sheet" ? "document" : "sheet";
  return isEdited(draft, other) ? other : null;
};

const pack = async (draft: TAnswerDraft, mode: TEditorMode, name: string): Promise<{ file: File; text: string }> => {
  if (mode === "sheet") {
    const book = draft.readBook ? await draft.readBook() : draft.book;
    if (!book) throw new Error("SHEET_NOT_OPEN");
    draft.book = book;
    return { file: await bookToFile(book, xlsxName(name, i18n.t("editor:mode.sheet"))), text: bookText(book) };
  }
  const text = draft.text ?? "";
  const fileName = xlsxName(name, i18n.t("editor:mode.document")).replace(/xlsx$/, "md");
  return { file: new File([text], fileName, { type: "text/markdown" }), text };
};

/**
 * 에디터 칸에 쓰는 답을 들고 있다가, 저장·제출할 때 파일로 올려 응답 값에 넣는다.
 * @param slot 쓰는 자리(새 응답·임시 저장·고치기). 바뀌면 들고 있던 답을 버린다.
 */
const useEditorAnswers = (slot: string, fields?: TAltFormField[]) => {
  const { FileAPI } = useAPIv2();
  const drafts = useRef(new Map<string, TAnswerDraft>());
  const lastId = useRef(0);
  const slotRef = useRef(slot);
  if (slotRef.current !== slot) {
    slotRef.current = slot;
    drafts.current = new Map();
  }
  const latest = useRef({ FileAPI, fields });
  latest.current = { FileAPI, fields };

  return useMemo(
    () => ({
      /** 이 칸에 쓰는 답. 응답 값이 밖에서 바뀌었으면(다른 응답 가져오기) 새로 시작한다. */
      draftOf: (fieldId: string, saved: TEditorAnswer | null, startMode: TEditorMode): TAnswerDraft => {
        const key = saved?.key ?? "";
        const held = drafts.current.get(fieldId);
        if (held && (held.startKey === key || held.ownKeys.includes(key))) return held;
        lastId.current += 1;
        const draft: TAnswerDraft = {
          id: lastId.current,
          startKey: key,
          ownKeys: [],
          mode: saved?.editor ?? startMode,
          edits: { document: 0, sheet: 0 },
          saved: { document: 0, sheet: 0 },
        };
        drafts.current.set(fieldId, draft);
        return draft;
      },
      isEdited: (fieldId: string) => {
        const draft = drafts.current.get(fieldId);
        return !!draft && modeToSave(draft) !== null;
      },
      hasEdits: () => Array.from(drafts.current.values()).some((draft) => modeToSave(draft) !== null),
      /** 고친 답을 올리고, 그 값을 넣은 응답 값을 돌려준다 */
      flush: async (data: Record<string, any>): Promise<Record<string, any>> => {
        const next = { ...data };
        for (const [fieldId, draft] of Array.from(drafts.current.entries())) {
          const mode = modeToSave(draft);
          if (!mode) continue;
          const at = draft.edits[mode];
          const label = latest.current.fields?.find((field) => field._id === fieldId)?.label ?? "";
          const { file, text } = await pack(draft, mode, label);
          const form = new FormData();
          form.append("file", file);
          const { originalName, key, mimeType, size } = await latest.current.FileAPI.CUploadFileForm({ data: form });
          const answer: TEditorAnswer = { originalName, key, mimeType, size, editor: mode, text: text.slice(0, MAX_COPY) };
          draft.ownKeys.push(key);
          draft.saved[mode] = at;
          next[fieldId] = [answer];
        }
        return next;
      },
      clear: () => {
        drafts.current = new Map();
      },
    }),
    []
  );
};

export type TEditorAnswers = ReturnType<typeof useEditorAnswers>;
export default useEditorAnswers;
