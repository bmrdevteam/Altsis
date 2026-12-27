import i18n from "i18n";
import { useRef, useState } from "react";
import Popup from "components/popup/Popup";
import Svg from "assets/svg/Svg";
import { messageFromBody } from "hooks/_message";
import { TExtractNotice } from "hooks/aiLibraryAPI";
import { TAiLibraryItem } from "types/schools";
import { LibraryFields, TLibraryFields, toneClass } from "./LibraryChips";
import { kindTone } from "./libraryFilters";
import DriveAttach from "components/drive/attach/DriveAttach";
import { namesOf } from "components/drive/attach/attachFiles";
import { LIBRARY_FILE_ACCEPT, extensionOf, libraryErrorText } from "./libraryFiles";
import style from "./alterLibrary.module.scss";

type Props = {
  isStaff: boolean;
  /** 파일 하나를 항목으로 만든다. */
  uploadOne: (file: File, fields: TLibraryFields) => Promise<{ item: TAiLibraryItem; extractNotice?: TExtractNotice }>;
  onUploaded: (items: TAiLibraryItem[]) => void;
  onClose: () => void;
};

/**
 * 파일 올리기. 올리기 전에 유형과 공개 범위를 고른다(전에는 관리자가 고른 파일이 곧바로 학교 전체에 공개됐다).
 * 학습정보는 원문을 함께 두고, 지침은 파일의 글이 항목의 글이 된다.
 */
const LibraryUpload = ({ isStaff, uploadOne, onUploaded, onClose }: Props) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [fields, setFields] = useState<TLibraryFields>({ kind: "learning", visibility: "personal", skillTags: [] });
  const [busy, setBusy] = useState(false);

  const addFiles = (list: FileList | File[] | null) => {
    const picked = Array.from(list || []);
    setFiles((prev) => [...prev, ...picked.filter((f) => !prev.some((p) => p.name === f.name && p.size === f.size))]);
  };

  const upload = async () => {
    setBusy(true);
    const done: TAiLibraryItem[] = [];
    const failed: File[] = [];
    const messages: string[] = [];
    // 학교 문서를 저장하며 스킬 연결을 고치므로 차례로 올린다.
    for (const file of files) {
      try {
        const { item, extractNotice } = await uploadOne(file, fields);
        done.push(item);
        if (extractNotice) messages.push(`${file.name}: ${messageFromBody(extractNotice)}`);
      } catch (err) {
        failed.push(file);
        messages.push(`${file.name}: ${libraryErrorText(err)}`);
      }
    }
    setBusy(false);
    setFiles(failed);
    if (done.length) onUploaded(done);
    if (messages.length) alert(messages.join("\n"));
    if (!failed.length) onClose();
  };

  const uploadLabel = i18n.t("pages:alterLibrary.upload");
  return (
    <Popup
      title={
        <span className={style.popupTitle}>
          {uploadLabel}
          <button type="button" className={`${style.button} ${style.buttonMain}`} onClick={upload} disabled={busy || !files.length}>
            {busy ? i18n.t("pages:alterLibrary.uploading") : files.length ? `${uploadLabel} ${files.length}` : uploadLabel}
          </button>
        </span>
      }
      setState={() => !busy && onClose()}
      closeBtn
      contentScroll
      style={{ maxWidth: "600px", width: "100%" }}
    >
      <div className={`${style.page} ${style.stack}`}>
        <div>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={LIBRARY_FILE_ACCEPT}
            style={{ display: "none" }}
            data-testid="library-upload-input"
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            className={style.drop}
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              addFiles(e.dataTransfer.files);
            }}
          >
            <Svg type="upload" width="24px" height="24px" />
            {i18n.t("pages:alterLibrary.pickFile")}
            <small>PDF, HWP, HWPX, DOCX, XLSX, PPTX, MD, TXT, CSV · 10MB</small>
          </button>
          {!busy && <DriveAttach accepts={namesOf(LIBRARY_FILE_ACCEPT)} onFiles={addFiles} />}
          {files.map((file) => (
            <div key={`${file.name}:${file.size}`} className={style.file} style={{ marginTop: 8 }}>
              <span className={`${style.badge} ${toneClass(kindTone(fields.kind))}`}>{extensionOf(file.name).toUpperCase()}</span>
              <span className={style.fileName}>{file.name}</span>
              <button
                type="button"
                className={style.iconButton}
                disabled={busy}
                title={i18n.t("pages:alterLibrary.remove")}
                aria-label={i18n.t("pages:alterLibrary.remove")}
                onClick={() => setFiles((prev) => prev.filter((f) => f !== file))}
              >
                <Svg type="x" width="18px" height="18px" />
              </button>
            </div>
          ))}
        </div>
        <LibraryFields value={fields} isStaff={isStaff} onChange={(patch) => setFields((prev) => ({ ...prev, ...patch }))} />
      </div>
    </Popup>
  );
};

export default LibraryUpload;
