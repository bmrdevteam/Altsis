import { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import i18n from "i18n";
import { lostText } from "components/drive/file/lostParts";
import { isSourceMode, TEditorMode, TSourceMode } from "components/editorModes/editorModes";
import ModeDraftBanner from "components/editorModes/ModeDraftBanner";
import ModeMenu from "components/editorModes/ModeMenu";
import ModePicker from "components/editorModes/ModePicker";
import useModeDraft, { contentOfDraft } from "components/editorModes/useModeDraft";
import SourceEditor, { TSourceHandle } from "components/editorModes/SourceEditor";
import SourceFile from "components/editorModes/SourceFile";
import { SOURCES, TSourceContent } from "components/editorModes/sources";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useSourceFileAPI from "hooks/useSourceFileAPI";
import Svg from "assets/svg/Svg";
import RibbonButton from "components/editorRibbon/RibbonButton";
import { RibbonHostProvider } from "components/editorRibbon/ribbonHost";
import ribbon from "components/editorRibbon/ribbon.module.scss";
import { openStart, TDocStart, TOpenedStart } from "pages/boards/postMode/docStart";
import useDocFile from "pages/boards/postMode/useDocFile";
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
  /** 임시 저장. 할 수 없는 때면 없다 */
  onSave?: () => void;
};

/** 활동 양식의 에디터 칸: 고정이면 그 에디터만, 자유면 무엇으로 쓸지 먼저 고른다 */
const EditorAnswerField = ({ field, value, answers, onEdit, renderDocument, keep, onSave }: Props) => {
  const saved = editorAnswerOf(value);
  const modes = modesOf(editorOf(field) ?? "free");
  const draft = answers.draftOf(field._id, saved, (!field.content?.trim() && startModesOf(field)[0]) || modes[0]);
  return (
    <AnswerEditor key={draft.id} blank={modes.length > 1 && !saved && !field.content?.trim() && !startModesOf(field).length} field={field} saved={saved} draft={draft} modes={modes} answers={answers} onEdit={onEdit} renderDocument={renderDocument} keep={keep} onSave={onSave} />
  );
};

/** 고치는 칸을 거치지 않고 아는 그 모드의 내용 */
const heldOf = (draft: TAnswerDraft, mode: TEditorMode): TSourceContent | null =>
  (isSourceMode(mode) ? draft.held[mode] : draft.text) ?? null;

type EditorProps = Pick<Props, "field" | "answers" | "onEdit" | "renderDocument" | "keep" | "onSave"> & {
  saved: TEditorAnswer | null;
  draft: TAnswerDraft;
  modes: TEditorMode[];
  /** 자유 칸이고, 앞서 낸 답도 받아서 시작할 것도 없다 */
  blank: boolean;
};

const AnswerEditor = ({ blank, field, saved, draft, modes, answers, onEdit, renderDocument, keep, onSave }: EditorProps) => {
  const { t } = useTranslation("editor");
  const [mode, setMode] = useState(draft.mode);
  const [picking, setPicking] = useState(() => blank && !draft.picked && modeToSave(draft) === null);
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
      fill(found.mode, content);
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
  /** 그 모드를 이 내용으로 새로 연다 */
  const fill = (next: TEditorMode, content: TSourceContent) => {
    latestRound.current += 1;
    if (isSourceMode(next)) draft.held[next] = content;
    else draft.text = content as string;
    markEdited(next)();
    show(next);
    setRound(latestRound.current);
  };
  const show = (next: TEditorMode) => {
    draft.mode = next;
    draft.picked = true;
    setMode(next);
    setPicking(false);
  };
  const pick = async (next: TEditorMode) => {
    // 돌아왔을 때 이어서 쓰도록 고치던 원본을 먼저 받아 둔다
    await draft.sync?.();
    show(next);
  };
  /** 쓰던 것이나 사라지는 것이 있으면 바꿔도 되는지 묻는다 */
  const mayReplace = ({ mode: next, lost }: TOpenedStart) => {
    const written = draft.edited.includes(next) || saved?.editor === next;
    const lines = [lost.length && i18n.t("boards:drive.loss.desc"), ...lost.map(lostText), written && t("mode.replaceConfirm")].filter(Boolean);
    return !lines.length || window.confirm(lines.join("\n"));
  };
  const file = useDocFile({
    modes,
    onStart: async (start: TDocStart) => {
      const opened = await openStart(start);
      if (!opened) return window.alert(t(SOURCES[start.importedMode as TSourceMode].unreadable));
      if (!mayReplace(opened)) return undefined;
      await draft.sync?.();
      return fill(opened.mode, opened.content);
    },
  });
  const openRow = { key: "open", icon: "upload", label: t(file.opening ? "mode.opening" : "mode.openFile"), run: file.pick, disabled: file.opening };
  const fileTools = (
    <>
      <RibbonButton icon="upload" label={openRow.label} off={file.opening} onClick={file.pick} />
      {modes.length > 1 && (
        <ModeMenu className={ribbon.named} label={t("mode.other")} modes={modes.filter((item) => item !== mode)} onPick={pick} disabled={file.opening}>
          <Svg type="copy" width="18px" height="18px" />
          {t("mode.other")}
        </ModeMenu>
      )}
    </>
  );
  return (
    <div className={style.field}>
      {file.input}
      {kept.found && modes.includes(kept.found.mode) && <ModeDraftBanner draft={kept.found} onRestore={restore} onDrop={kept.drop} />}
      {picking && <ModePicker onPick={pick} rows={[openRow]} />}
      <RibbonHostProvider value={{ file: fileTools, title: field.label ?? "", onSave, expandable: true }}>
      {picking ? null : isSourceMode(mode) ? (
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
      </RibbonHostProvider>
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
