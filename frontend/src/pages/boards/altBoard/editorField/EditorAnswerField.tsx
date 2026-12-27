import { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import EditorModeTabs from "components/editorModes/EditorModeTabs";
import { isSourceMode, TEditorMode, TSourceMode } from "components/editorModes/editorModes";
import ModeDraftBanner from "components/editorModes/ModeDraftBanner";
import useModeDraft, { contentOfDraft } from "components/editorModes/useModeDraft";
import SourceEditor, { TSourceHandle } from "components/editorModes/SourceEditor";
import SourceFile from "components/editorModes/SourceFile";
import { SOURCES, TSourceContent } from "components/editorModes/sources";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useSourceFileAPI from "hooks/useSourceFileAPI";
import type { TAltFormField } from "types/altForm";
import { editorOf, modesOf, startModesOf, startOf } from "./fieldEditor";
import useFieldAlter from "./useFieldAlter";
import useFormFileText from "./useFormFileText";
import { editorAnswerOf, modeToSave, TAnswerDraft, TEditorAnswer, TEditorAnswers } from "./useEditorAnswers";
import style from "./editorField.module.scss";

type TDocumentEditor = (props: { value: string; onChange: (text: string) => void; onUserEdit: () => void }) => ReactNode;

type Props = {
  field: TAltFormField;
  value: unknown;
  answers: TEditorAnswers;
  /** 답을 고쳤다 */
  onEdit: () => void;
  /** 글 에디터는 활동 화면의 것(그림 올리기 등)을 쓴다 */
  renderDocument: TDocumentEditor;
  /** 임시글을 남길 사람과 자리 */
  keep: { userId?: string; place: string };
};

/** 활동 양식의 에디터 칸: 고정이면 그 에디터만, 자유면 탭으로 고른다 */
const EditorAnswerField = ({ field, value, answers, onEdit, renderDocument, keep }: Props) => {
  const saved = editorAnswerOf(value);
  const modes = modesOf(editorOf(field) ?? "free");
  const draft = answers.draftOf(field._id, saved, (!field.content?.trim() && startModesOf(field)[0]) || modes[0]);
  return (
    <AnswerEditor key={draft.id} field={field} saved={saved} draft={draft} modes={modes} answers={answers} onEdit={onEdit} renderDocument={renderDocument} keep={keep} />
  );
};

/** 고치는 칸을 거치지 않고 아는 그 모드의 내용 */
const heldOf = (draft: TAnswerDraft, mode: TEditorMode): TSourceContent | null =>
  (isSourceMode(mode) ? draft.held[mode] : draft.text) ?? null;

type EditorProps = Pick<Props, "field" | "answers" | "onEdit" | "renderDocument" | "keep"> & {
  saved: TEditorAnswer | null;
  draft: TAnswerDraft;
  modes: TEditorMode[];
};

const AnswerEditor = ({ field, saved, draft, modes, answers, onEdit, renderDocument, keep }: EditorProps) => {
  const [mode, setMode] = useState(draft.mode);
  /** 처음 열 때의 저장본. 저장해서 키가 바뀌어도 고치던 화면을 새로 열지 않는다. */
  const [first] = useState(saved);
  const edits = useRef(0);
  const [resumed] = useState(() => modeToSave(draft) !== null);
  /** 임시글을 복원할 때마다 올라 고치는 칸을 새로 연다 */
  const [round, setRound] = useState(0);
  const latestRound = useRef(0);
  const kept = useModeDraft({
    active: true,
    resumed,
    userId: keep.userId,
    place: keep.place,
    title: field.label ?? "",
    source: {
      unsavedMode: () => modeToSave(draft),
      edits,
      peek: async () => {
        const last = modeToSave(draft);
        if (!last) return null;
        if (last === draft.mode && draft.peek) return draft.peek();
        return heldOf(draft, last);
      },
      held: () => {
        const last = modeToSave(draft);
        // 지금 열린 시트·발표·홈페이지는 칸이 닫히며 마지막 내용을 넘긴다(onClose)
        return last && (last === "document" || last !== draft.mode) ? heldOf(draft, last) : null;
      },
    },
  });
  const restore = async () => {
    const found = kept.found;
    if (!found) return;
    try {
      const content = await contentOfDraft(found);
      kept.take();
      latestRound.current += 1;
      if (isSourceMode(found.mode)) draft.held[found.mode] = content;
      else draft.text = content as string;
      draft.mode = found.mode;
      markEdited(found.mode)();
      setMode(found.mode);
      setRound(latestRound.current);
    } catch (error) {
      ALERT_ERROR(error);
    }
  };
  const markEdited = useCallback(
    (edited: TEditorMode) => () => {
      edits.current += 1;
      answers.markEdited(draft, edited);
      onEdit();
    },
    [answers, draft, onEdit]
  );
  return (
    <div className={style.field}>
      {kept.found && modes.includes(kept.found.mode) && <ModeDraftBanner draft={kept.found} onRestore={restore} onDrop={kept.drop} />}
      <EditorModeTabs
        mode={mode}
        modes={modes}
        onChange={async (next) => {
          // 돌아왔을 때 이어서 쓰도록 고치던 원본을 먼저 받아 둔다
          await draft.sync?.();
          draft.mode = next;
          setMode(next);
        }}
      />
      {isSourceMode(mode) ? (
        <SourceAnswer
          key={`${mode}-${round}`}
          mode={mode}
          label={field.label ?? ""}
          draft={draft}
          file={first?.editor === mode ? first : startOf(field, mode)}
          onEdit={markEdited(mode)}
          onClose={(last) => {
            // 복원하면서 닫힌 칸의 내용이 복원한 것을 덮지 않게 한다
            if (latestRound.current !== round) return;
            draft.held[mode] = last;
            kept.onClose(last);
          }}
        />
      ) : (
        <DocumentAnswer
          key={round}
          draft={draft}
          file={first?.editor === "document" ? first : null}
          start={field.content ?? ""}
          onEdit={markEdited("document")}
          renderDocument={renderDocument}
        />
      )}
    </div>
  );
};

type SourceProps = { mode: TSourceMode; label: string; draft: TAnswerDraft; onEdit: () => void; onClose: (last: TSourceContent) => void };

const SourceAnswer = ({ file, ...rest }: SourceProps & { file: { key: string } | null }) => {
  const { mode, draft } = rest;
  const { RFormFile } = useSourceFileAPI();
  const [start] = useState<TSourceContent | null>(() => draft.held[mode] ?? (file ? null : SOURCES[mode].fromText("")));
  if (start !== null) return <SourcePane {...rest} content={start} />;
  return (
    <SourceFile mode={mode} source={file!.key} load={() => RFormFile(file!.key)}>
      {(content) => <SourcePane {...rest} content={content} />}
    </SourceFile>
  );
};

const SourcePane = ({ mode, label, draft, onEdit, onClose, content }: SourceProps & { content: TSourceContent }) => {
  const editor = useRef<TSourceHandle>(null);
  const box = useRef<HTMLDivElement>(null);
  useFieldAlter({ mode, editor, label, box });
  useEffect(() => {
    const sync = async () => {
      if (editor.current) draft.held[mode] = await editor.current.read();
    };
    const peek = async () => (await (editor.current?.peek?.() ?? editor.current?.read())) ?? null;
    draft.sync = sync;
    draft.peek = peek;
    return () => {
      if (draft.sync === sync) draft.sync = undefined;
      if (draft.peek === peek) draft.peek = undefined;
    };
  }, [draft, mode]);
  return (
    <div ref={box}>
      <SourceEditor
        ref={editor}
        mode={mode}
        content={content}
        className={style.pane}
        onEdit={onEdit}
        onClose={onClose}
      />
    </div>
  );
};

type DocumentProps = Pick<Props, "renderDocument"> & {
  draft: TAnswerDraft;
  file: TEditorAnswer | null;
  start: string;
  onEdit: () => void;
};

const DocumentAnswer = ({ draft, file, start, onEdit, renderDocument }: DocumentProps) => {
  const { t } = useTranslation("editor");
  const loaded = useFormFileText(draft.text === undefined ? file?.key : undefined);
  const [text, setText] = useState<string | null>(draft.text ?? (file ? null : start));
  const value = text ?? loaded.text;
  if (value === null) {
    return (
      <div className={style.notice} role={loaded.failed ? "alert" : undefined}>
        {t(loaded.failed ? "sheet.downloadFailed" : "mode.opening")}
      </div>
    );
  }
  return (
    <>
      {renderDocument({
        value,
        onChange: (next) => {
          draft.text = next;
          setText(next);
        },
        onUserEdit: onEdit,
      })}
    </>
  );
};

export default EditorAnswerField;
