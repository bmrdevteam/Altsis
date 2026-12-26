import { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import EditorModeTabs from "components/editorModes/EditorModeTabs";
import { isSourceMode, TEditorMode, TSourceMode } from "components/editorModes/editorModes";
import SourceEditor, { TSourceHandle } from "components/editorModes/SourceEditor";
import SourceFile from "components/editorModes/SourceFile";
import { SOURCES, TSourceContent } from "components/editorModes/sources";
import useSourceFileAPI from "hooks/useSourceFileAPI";
import type { TAltFormField } from "types/altForm";
import { editorOf, modesOf, startModesOf, startOf } from "./fieldEditor";
import useFieldAlter from "./useFieldAlter";
import useFormFileText from "./useFormFileText";
import { editorAnswerOf, TAnswerDraft, TEditorAnswer, TEditorAnswers } from "./useEditorAnswers";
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
};

/** 활동 양식의 에디터 칸: 고정이면 그 에디터만, 자유면 탭으로 고른다 */
const EditorAnswerField = ({ field, value, answers, onEdit, renderDocument }: Props) => {
  const saved = editorAnswerOf(value);
  const modes = modesOf(editorOf(field) ?? "free");
  const draft = answers.draftOf(field._id, saved, (!field.content?.trim() && startModesOf(field)[0]) || modes[0]);
  return (
    <AnswerEditor key={draft.id} field={field} saved={saved} draft={draft} modes={modes} answers={answers} onEdit={onEdit} renderDocument={renderDocument} />
  );
};

type EditorProps = Pick<Props, "field" | "answers" | "onEdit" | "renderDocument"> & {
  saved: TEditorAnswer | null;
  draft: TAnswerDraft;
  modes: TEditorMode[];
};

const AnswerEditor = ({ field, saved, draft, modes, answers, onEdit, renderDocument }: EditorProps) => {
  const [mode, setMode] = useState(draft.mode);
  /** 처음 열 때의 저장본. 저장해서 키가 바뀌어도 고치던 화면을 새로 열지 않는다. */
  const [first] = useState(saved);
  const markEdited = useCallback(
    (edited: TEditorMode) => () => {
      answers.markEdited(draft, edited);
      onEdit();
    },
    [answers, draft, onEdit]
  );
  return (
    <div className={style.field}>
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
          key={mode}
          mode={mode}
          label={field.label ?? ""}
          draft={draft}
          file={first?.editor === mode ? first : startOf(field, mode)}
          onEdit={markEdited(mode)}
        />
      ) : (
        <DocumentAnswer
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

type SourceProps = { mode: TSourceMode; label: string; draft: TAnswerDraft; onEdit: () => void };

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

const SourcePane = ({ mode, label, draft, onEdit, content }: SourceProps & { content: TSourceContent }) => {
  const editor = useRef<TSourceHandle>(null);
  const box = useRef<HTMLDivElement>(null);
  useFieldAlter({ mode, editor, label, box });
  useEffect(() => {
    const sync = async () => {
      if (editor.current) draft.held[mode] = await editor.current.read();
    };
    draft.sync = sync;
    return () => {
      if (draft.sync === sync) draft.sync = undefined;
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
        onClose={(last) => {
          draft.held[mode] = last;
        }}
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
