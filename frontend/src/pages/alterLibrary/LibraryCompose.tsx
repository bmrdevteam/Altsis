import i18n from "i18n";
import { MutableRefObject, useEffect, useRef, useState } from "react";
import Svg from "assets/svg/Svg";
import { MarkdownEditor } from "components/markdown";
import { messageFromBody } from "hooks/_message";
import { TExtractNotice } from "hooks/aiLibraryAPI";
import { formatFileSize } from "pages/boards/altBoard/formFilePreview";
import { TAiLibraryItem } from "types/schools";
import { LibraryFields, TLibraryFields, toneClass } from "./LibraryChips";
import { ComposeSnapshot, composeIsEmpty, useComposeGuard } from "./composeGuard";
import { skillLabel } from "./libraryFilters";
import { INSTRUCTION_MAX_CHARS, LIBRARY_FILE_ACCEPT, alertLibraryError, extensionOf, instructionUsage, isPlainFileText, withoutExtension } from "./libraryFiles";
import style from "./alterLibrary.module.scss";

export type TLibraryDraft = TLibraryFields & { title: string; content: string };

type Props = {
  item: TAiLibraryItem | null;
  items: TAiLibraryItem[];
  isStaff: boolean;
  leaveRef: MutableRefObject<(() => boolean) | null>;
  onBack: () => void;
  /** 저장하고 화면을 옮긴다. release는 옮기기 직전에 부른다(실패하면 쓴 글을 계속 지킨다). */
  onSave: (draft: TLibraryDraft, release: () => void) => Promise<void>;
  /** 파일의 글자만 읽는다. */
  readFile: (file: File, kind: TLibraryFields["kind"]) => Promise<{ fileName: string; content: string; extractNotice?: TExtractNotice }>;
  /** 항목의 파일을 바꾼다. */
  replaceFile: (item: TAiLibraryItem, file: File) => Promise<TAiLibraryItem | null>;
};

const draftOf = (item: TAiLibraryItem | null, isStaff: boolean): TLibraryDraft => ({
  kind: item?.kind || "learning",
  visibility: item ? item.visibility || "school" : isStaff ? "school" : "personal",
  title: item?.title || "",
  content: item?.content || "",
  skillTags: item?.skillTags || [],
});

const LibraryCompose = ({ item, items, isStaff, leaveRef, onBack, onSave, readFile, replaceFile }: Props) => {
  const [draft, setDraft] = useState<TLibraryDraft>(() => draftOf(item, isStaff));
  const [busy, setBusy] = useState<"" | "save" | "file">("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [opened] = useState<ComposeSnapshot>(draft);
  const guard = useComposeGuard(opened, draft);
  const patch = (next: Partial<TLibraryDraft>) => setDraft((prev) => ({ ...prev, ...next }));

  leaveRef.current = guard.confirmLeave;
  useEffect(
    () => () => {
      leaveRef.current = null;
    },
    [leaveRef]
  );

  const instruction = draft.kind === "instruction";
  // 파일에서 뽑은 줄글은 서식 편집기에 넣으면 줄과 표가 풀리므로 글 칸에서 고친다.
  const plain = instruction || isPlainFileText(item);
  const usage = instruction && draft.visibility === "school" ? instructionUsage(items, { ...draft, itemId: item?._id }) : [];

  const changeFields = (next: Partial<TLibraryFields>) => {
    if (!next.kind || isPlainFileText(item)) return patch(next);
    return patch({ ...next, content: next.kind === "instruction" ? guard.toInstruction(draft.content) : guard.toLearning(draft.content) });
  };

  const save = async () => {
    setBusy("save");
    await onSave(draft, guard.release);
    setBusy("");
  };

  const pickFile = async (file: File) => {
    setBusy("file");
    try {
      if (item?.fileKey) {
        const next = await replaceFile(item, file);
        if (next) {
          guard.rebase({ content: next.content });
          patch({ content: next.content });
        }
        return;
      }
      if (draft.content.trim() && !window.confirm(i18n.t("pages:alterLibrary.openFileConfirm"))) return;
      const { fileName, content, extractNotice } = await readFile(file, draft.kind);
      if (content) patch({ content, title: draft.title.trim() ? draft.title : withoutExtension(fileName) });
      if (extractNotice) alert(messageFromBody(extractNotice));
    } catch (err) {
      alertLibraryError(err);
    } finally {
      setBusy("");
    }
  };

  const cancelLabel = i18n.t("pages:alterLibrary.cancel");
  const openFileLabel = i18n.t("pages:alterLibrary.openFile");
  return (
    <>
      <div className={style.head}>
        <button type="button" className={style.iconButton} title={cancelLabel} aria-label={cancelLabel} onClick={() => {
          if (!guard.confirmLeave()) return;
          guard.release();
          onBack();
        }}>
          <Svg type="chevronLeft" width="22px" height="22px" />
        </button>
        <h2 className={style.headTitle}>{item ? i18n.t("pages:alterLibrary.editItem") : i18n.t("pages:alterLibrary.newItem")}</h2>
        <div className={style.actions}>
          <input
            ref={fileRef}
            type="file"
            accept={LIBRARY_FILE_ACCEPT}
            style={{ display: "none" }}
            data-testid="library-compose-input"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) pickFile(file);
            }}
          />
          {instruction && !item?.fileKey ? (
            <button type="button" className={style.button} disabled={!!busy} aria-label={openFileLabel} onClick={() => fileRef.current?.click()}>
              <Svg type="upload" width="17px" height="17px" />
              <span className={style.onlyWide}>{openFileLabel}</span>
            </button>
          ) : null}
          <button type="button" className={`${style.button} ${style.buttonMain}`} onClick={save} disabled={!!busy || composeIsEmpty(draft.title, draft.content)}>
            {item ? i18n.t("pages:alterLibrary.save") : i18n.t("pages:alterLibrary.create")}
          </button>
        </div>
      </div>
      <div className={style.columns}>
        <div className={`${style.card} ${style.stack}`}>
          <label className={style.field}>
            <span className={style.label}>{i18n.t("pages:alterLibrary.itemTitle")}</span>
            <input className={style.titleInput} value={draft.title} onChange={(e) => patch({ title: e.target.value })} />
          </label>
          <div className={style.field}>
            <span className={style.label} id="library-content-label">
              {i18n.t("pages:alterLibrary.content")}
            </span>
            {plain ? (
              <textarea
                className={style.textarea}
                aria-labelledby="library-content-label"
                value={draft.content}
                maxLength={instruction ? INSTRUCTION_MAX_CHARS : undefined}
                onChange={(e) => patch({ content: e.target.value })}
              />
            ) : (
              <MarkdownEditor value={draft.content} onChange={(content: string) => patch({ content })} placeholder={i18n.t("pages:alterLibrary.learningPlaceholder")} minHeight="420px" />
            )}
          </div>
        </div>
        <div className={style.stack}>
          <div className={`${style.card} ${style.stack}`}>
            <LibraryFields value={draft} isStaff={isStaff} onChange={changeFields} />
            {usage.map(({ skill, used, max }) => (
              <div key={skill} className={`${style.usage} ${used > max ? style.usageOver : ""}`}>
                <div className={style.usageText}>
                  <span>{skillLabel(skill)}</span>
                  <span>{i18n.t("pages:alterLibrary.usage", { n: used.toLocaleString(), max: max.toLocaleString() })}</span>
                </div>
                <div className={style.usageBar}>
                  <span style={{ width: `${Math.min(100, (used / max) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
          {item?.fileKey ? (
            <div className={`${style.card} ${style.field}`}>
              <span className={style.label}>{i18n.t("pages:alterLibrary.original")}</span>
              <div className={style.file}>
                <span className={`${style.badge} ${toneClass("Optional")}`}>{extensionOf(item.fileName).toUpperCase()}</span>
                <span className={style.fileName}>
                  {item.fileName} <small>{formatFileSize(item.fileSize)}</small>
                </span>
              </div>
              <div>
                <button type="button" className={style.button} disabled={!!busy} onClick={() => fileRef.current?.click()}>
                  <Svg type="refresh" width="17px" height="17px" />
                  {busy === "file" ? i18n.t("pages:alterLibrary.uploading") : i18n.t("pages:alterLibrary.replaceFile")}
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
};

export default LibraryCompose;
