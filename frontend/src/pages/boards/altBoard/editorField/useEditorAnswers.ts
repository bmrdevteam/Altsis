import { useMemo, useReducer, useRef } from "react";
import useAPIv2 from "hooks/useAPIv2";
import i18n from "i18n";
import { TEditorMode, TSourceMode } from "components/editorModes/editorModes";
import { fileNameOf } from "components/editorModes/fileName";
import { SOURCES, TSourceContent } from "components/editorModes/sources";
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
  /** 자유 칸에서 무엇으로 쓸지 골랐다 */
  picked?: boolean;
  /** 모드마다 쓰던 원본 */
  held: Partial<Record<TSourceMode, TSourceContent>>;
  /** 지금 고치는 칸이 열려 있으면 그 내용을 held에 옮긴다 */
  sync?: () => Promise<void>;
  /** 쓰던 것을 멈추지 않고 본, 지금 고치는 칸의 내용 */
  peek?: () => Promise<TSourceContent | null>;
  /** 문서 모드에 쓰던 글 */
  text?: string;
  /** 마지막 저장 뒤 고친 모드. 뒤에 있을수록 나중에 고친 것 */
  edited: TEditorMode[];
  /** 올렸지만 아직 응답 값에 넣어 주지 못한 답(뒤 칸을 올리다 끊김). 더 고치지 않았으면 다시 저장할 때 이 답을 낸다. */
  sent?: TEditorAnswer;
};

/** 글 사본의 상한. 응답 목록에 함께 실리므로 짧게 둔다. */
const MAX_COPY = 5000;

/** 낼 모드: 지금 연 것. 연 것은 손대지 않고 다른 것만 썼으면 마지막에 쓴 것. */
export const modeToSave = ({ edited, mode }: TAnswerDraft): TEditorMode | null =>
  edited.includes(mode) ? mode : edited[edited.length - 1] ?? null;

const pack = async (draft: TAnswerDraft, mode: TEditorMode, name: string): Promise<{ file: File; text: string }> => {
  if (mode === "document") {
    const text = draft.text ?? "";
    return { file: new File([text], fileNameOf(name, i18n.t("editor:mode.document"), "md"), { type: "text/markdown" }), text };
  }
  if (draft.mode === mode) await draft.sync?.();
  const content = draft.held[mode];
  if (content === undefined) throw new Error("SOURCE_NOT_OPEN");
  return { file: await SOURCES[mode].toFile(content, name), text: SOURCES[mode].toText(content) };
};

/**
 * 에디터 칸에 쓰는 답을 들고 있다가, 저장·제출할 때 파일로 올려 응답 값에 넣는다.
 * @param slot 쓰는 자리(새 응답·임시 저장·고치기). 바뀌면 들고 있던 답을 버린다. 첫 저장으로 자리가 생긴 것이면 moveTo로 그대로 옮긴다.
 */
const useEditorAnswers = (slot: string, fields?: TAltFormField[]) => {
  const { FileAPI } = useAPIv2();
  const drafts = useRef(new Map<string, TAnswerDraft>());
  const lastId = useRef(0);
  const slotRef = useRef(slot);
  const movingTo = useRef<string | null>(null);
  if (slotRef.current !== slot) {
    if (movingTo.current !== slot) drafts.current = new Map();
    slotRef.current = slot;
    movingTo.current = null;
  }
  const [, redraw] = useReducer((count: number) => count + 1, 0);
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
          held: {},
          edited: [],
        };
        drafts.current.set(fieldId, draft);
        return draft;
      },
      /** 이 모드를 고쳤다. 안 올린 답이 처음 생길 때 화면을 다시 그린다(hasEdits를 보이는 곳이 있다). */
      markEdited: (draft: TAnswerDraft, mode: TEditorMode) => {
        const first = draft.edited.length === 0;
        draft.edited = [...draft.edited.filter((item) => item !== mode), mode];
        if (first) redraw();
      },
      isEdited: (fieldId: string) => {
        const draft = drafts.current.get(fieldId);
        return !!draft && (!!draft.sent || modeToSave(draft) !== null);
      },
      hasEdits: () => Array.from(drafts.current.values()).some((draft) => draft.sent || modeToSave(draft) !== null),
      /** 고친 답을 올리고, 그 값을 넣은 응답 값을 돌려준다 */
      flush: async (data: Record<string, any>): Promise<Record<string, any>> => {
        const next = { ...data };
        for (const [fieldId, draft] of Array.from(drafts.current.entries())) {
          const mode = modeToSave(draft);
          if (!mode) {
            if (draft.sent) next[fieldId] = [draft.sent];
            continue;
          }
          // 저장하는 사이에 고친 것은 다음 저장 몫이다. 낸 것 말고 다른 모드에 쓰던 것은 이 답에 밀려 끝난 것으로 본다.
          const before = draft.edited;
          draft.edited = [];
          const label = latest.current.fields?.find((field) => field._id === fieldId)?.label ?? "";
          let packed;
          let uploaded;
          try {
            packed = await pack(draft, mode, label);
            const form = new FormData();
            form.append("file", packed.file);
            uploaded = await latest.current.FileAPI.CUploadFileForm({ data: form });
          } catch (error) {
            draft.edited = [...before.filter((item) => !draft.edited.includes(item)), ...draft.edited];
            throw error;
          }
          const { originalName, key, mimeType, size } = uploaded;
          const answer: TEditorAnswer = { originalName, key, mimeType, size, editor: mode, text: packed.text.slice(0, MAX_COPY) };
          draft.ownKeys.push(key);
          draft.sent = answer;
          next[fieldId] = [answer];
        }
        drafts.current.forEach((draft) => (draft.sent = undefined));
        return next;
      },
      /** 방금 저장한 답이 이 자리로 옮겨 간다. 고치던 화면을 닫지 않고 이어 쓴다. */
      moveTo: (next: string) => {
        movingTo.current = next;
      },
      clear: () => {
        // 화면에서 사라지는 칸이 버린 것을 임시글로 다시 남기지 않게 한다
        drafts.current.forEach((draft) => {
          draft.edited = [];
          draft.sent = undefined;
        });
        drafts.current = new Map();
      },
    }),
    []
  );
};

export type TEditorAnswers = ReturnType<typeof useEditorAnswers>;
export default useEditorAnswers;
