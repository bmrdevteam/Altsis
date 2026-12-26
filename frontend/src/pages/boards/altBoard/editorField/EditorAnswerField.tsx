import { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import EditorModeTabs from "components/sheetBook/EditorModeTabs";
import SheetEditor, { TSheetEditorHandle } from "components/sheetBook/SheetEditor";
import SheetFile from "components/sheetBook/SheetFile";
import SheetView from "components/sheetBook/SheetView";
import type { TBook } from "components/sheetBook/book";
import { blankBook } from "components/sheetBook/bookFile";
import type { TEditorMode } from "components/sheetBook/editorModes";
import useSheetFileAPI from "hooks/useSheetFileAPI";
import type { TAltFormField } from "types/altForm";
import { useWideScreen } from "../recordSheet/useWideScreen";
import { editorOf, modesOf, sheetStartOf } from "./fieldEditor";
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
  const draft = answers.draftOf(field._id, saved, !field.content?.trim() && sheetStartOf(field) ? "sheet" : modes[0]);
  return (
    <AnswerEditor key={draft.id} field={field} saved={saved} draft={draft} modes={modes} onEdit={onEdit} renderDocument={renderDocument} />
  );
};

type EditorProps = Pick<Props, "field" | "onEdit" | "renderDocument"> & {
  saved: TEditorAnswer | null;
  draft: TAnswerDraft;
  modes: TEditorMode[];
};

const AnswerEditor = ({ field, saved, draft, modes, onEdit, renderDocument }: EditorProps) => {
  const [mode, setMode] = useState(draft.mode);
  /** 처음 열 때의 저장본. 저장해서 키가 바뀌어도 고치던 화면을 새로 열지 않는다. */
  const [first] = useState(saved);
  const markEdited = useCallback(
    (edited: TEditorMode) => () => {
      draft.edits[edited] += 1;
      onEdit();
    },
    [draft, onEdit]
  );
  return (
    <div className={style.field}>
      {modes.length > 1 && (
        <EditorModeTabs
          mode={mode}
          onChange={async (next) => {
            // 돌아왔을 때 이어서 쓰도록 고치던 시트를 먼저 받아 둔다
            if (draft.readBook) draft.book = await draft.readBook();
            draft.mode = next;
            setMode(next);
          }}
        />
      )}
      {mode === "sheet" ? (
        <SheetAnswer draft={draft} file={first?.editor === "sheet" ? first : sheetStartOf(field)} onEdit={markEdited("sheet")} />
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

const SheetAnswer = ({ draft, file, onEdit }: { draft: TAnswerDraft; file: { key: string } | null; onEdit: () => void }) => {
  const { t } = useTranslation("editor");
  const { RFormFile } = useSheetFileAPI();
  const [start] = useState<TBook | null>(() => draft.book ?? (file ? null : blankBook(t("sheet.defaultName"))));
  if (start) return <SheetPane book={start} draft={draft} onEdit={onEdit} />;
  return (
    <SheetFile source={file!.key} load={() => RFormFile(file!.key)}>
      {(book) => <SheetPane book={book} draft={draft} onEdit={onEdit} />}
    </SheetFile>
  );
};

const SheetPane = ({ book, draft, onEdit }: { book: TBook; draft: TAnswerDraft; onEdit: () => void }) => {
  const { t } = useTranslation("editor");
  const wide = useWideScreen();
  const editor = useRef<TSheetEditorHandle>(null);
  useEffect(() => {
    if (!wide) return undefined;
    const readBook = () => (editor.current ? editor.current.read() : Promise.resolve(draft.book ?? book));
    draft.readBook = readBook;
    return () => {
      if (draft.readBook === readBook) draft.readBook = undefined;
    };
  }, [book, draft, wide]);
  if (!wide) {
    return (
      <>
        <p className={style.narrow}>{t("sheet.wideOnly")}</p>
        <SheetView book={draft.book ?? book} />
      </>
    );
  }
  return (
    <div className={style.pane}>
      <SheetEditor
        ref={editor}
        book={book}
        onEdit={onEdit}
        onClose={(last) => {
          draft.book = last;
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
