import i18n from "i18n";
import { useEffect, useRef, useState } from "react";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
// 보드 양식의 첨부 카드·미리보기 창을 그대로 재사용한다
import DriveAttach from "components/drive/attach/DriveAttach";
import { fileTypeOf } from "components/drive/attach/attachFiles";
import FileAttachCard from "pages/boards/altBoard/FileAttachCard";
import FilePreviewModal from "pages/boards/altBoard/FilePreviewModal";
import {
  TFileCellAccept,
  TFileCellItem,
  fileCellAcceptAttr,
  isImageFileCellItem,
  normalizeFileCellValue,
  resolveFileCellMax,
  validateFileCellUpload,
} from "../../functions/fileCell";
import style from "./parsedFileCell.module.scss";

type Props = {
  /** 저장된 값 (첨부 목록) */
  value: unknown;
  accept?: TFileCellAccept;
  maxFiles?: number;
  align?: string;
  /** 있으면 업로드·삭제가 열린다 */
  onChange?: (items: TFileCellItem[]) => void;
};

/** 양식 첨부 이미지의 짧은 열람 주소를 받아 썸네일로 보인다 */
const ImageThumb = ({
  item,
  onOpen,
}: {
  item: TFileCellItem;
  onOpen: () => void;
}) => {
  const { FileAPI } = useAPIv2();
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setUrl(null);
    setFailed(false);
    let cancelled = false;
    FileAPI.RSignedUrlDocument({
      query: { key: item.key, fileName: item.originalName, view: true },
    })
      .then(({ preSignedUrl }) => {
        if (!cancelled) setUrl(preSignedUrl);
      })
      .catch((err) => {
        if (cancelled) return;
        setFailed(true);
        console.error("첨부 이미지 주소를 받지 못했습니다.", err);
      });
    return () => {
      cancelled = true;
    };
    // FileAPI는 렌더마다 새로 만들어지므로 키로만 다시 부른다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.key, item.originalName]);

  return (
    <button
      type="button"
      className={style.thumb}
      onClick={onOpen}
      title={item.originalName}
      aria-label={i18n.t("editor:fileCell.enlarge", { name: item.originalName })}
    >
      {url ? (
        <img src={url} alt={item.originalName} loading="lazy" />
      ) : (
        <span className={style.thumbStatus}>
          {i18n.t(failed ? "editor:fileCell.loadFailed" : "editor:fileCell.loading")}
        </span>
      )}
    </button>
  );
};

/**
 * 학습계획서(강의계획서) 등 양식 표의 파일셀.
 * 파일은 양식 첨부 저장소(/files/form)에 올리고, 셀 값에는 키 목록만 남긴다.
 */
const ParsedFileCell = ({
  value,
  accept,
  maxFiles,
  align,
  onChange,
}: Props) => {
  const { FileAPI } = useAPIv2();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<TFileCellItem[]>(() =>
    normalizeFileCellValue(value),
  );
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<TFileCellItem | null>(null);

  const editable = !!onChange;
  const max = resolveFileCellMax(maxFiles);

  const commit = (next: TFileCellItem[]) => {
    setItems(next);
    onChange?.(next);
    // EditorParser는 onInput으로 변경을 모은다. 업로드는 input 이벤트를
    // 내지 않으므로 같은 이벤트를 직접 올려 보낸다.
    rootRef.current?.dispatchEvent(new Event("input", { bubbles: true }));
  };

  const uploadFiles = async (files: File[]) => {
    if (!editable || !files.length) return;
    let next = items;
    setUploading(true);
    try {
      for (const file of files) {
        const problem = validateFileCellUpload(file, {
          accept,
          currentCount: next.length,
          maxFiles: max,
        });
        if (problem) {
          alert(problem);
          break;
        }
        const data = new FormData();
        data.append("file", file);
        const result = await FileAPI.CUploadFileForm({ data });
        next = [
          ...next,
          {
            originalName: result.originalName,
            key: result.key,
            mimeType: result.mimeType,
            size: result.size,
          },
        ];
        commit(next);
      }
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const removeAt = (index: number) => {
    commit(items.filter((_, i) => i !== index));
  };

  const images = items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => isImageFileCellItem(item));
  const others = items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => !isImageFileCellItem(item));

  if (!editable && !items.length) {
    return <div className={style.empty}>-</div>;
  }

  return (
    <div
      ref={rootRef}
      className={style.root}
      style={{ textAlign: align as any }}
    >
      {images.length > 0 && (
        <div className={style.thumbs}>
          {images.map(({ item, index }) => (
            <div key={item.key} className={style.thumbWrap}>
              <ImageThumb item={item} onOpen={() => setPreview(item)} />
              {editable && (
                <button
                  type="button"
                  className={style.remove}
                  onClick={() => removeAt(index)}
                  aria-label={i18n.t("editor:fileCell.deleteOf", { name: item.originalName })}
                >
                  ×
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {others.map(({ item, index }) => (
        <FileAttachCard
          key={item.key}
          file={item}
          onPreview={(f) => setPreview(f as TFileCellItem)}
          onRemove={editable ? () => removeAt(index) : undefined}
        />
      ))}

      {editable && items.length < max && (
        <>
          <input
            ref={inputRef}
            type="file"
            multiple={max - items.length > 1}
            accept={fileCellAcceptAttr(accept)}
            style={{ display: "none" }}
            onChange={(e) => uploadFiles(Array.from(e.target.files ?? []))}
          />
          <div
            className={style.drop}
            role="button"
            tabIndex={0}
            aria-label={i18n.t(accept === "image" ? "editor:fileCell.attachImage" : "editor:fileCell.attachFile")}
            aria-disabled={uploading}
            onClick={() => !uploading && inputRef.current?.click()}
            onKeyDown={(e) => {
              if (uploading) return;
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!uploading) uploadFiles(Array.from(e.dataTransfer.files));
            }}
          >
            {uploading
              ? i18n.t("editor:fileCell.uploading")
              : i18n.t(accept === "image" ? "editor:fileCell.dropImage" : "editor:fileCell.dropFile")}
            <span className={style.hint}>
              {i18n.t(items.length > 0 ? "editor:fileCell.hintN" : "editor:fileCell.hint", { max, n: items.length })}
            </span>
          </div>
          {!uploading && (
            <DriveAttach
              className={style.fromDrive}
              max={max - items.length}
              accepts={(name) => accept !== "image" || fileTypeOf(name).startsWith("image/")}
              onFiles={uploadFiles}
            />
          )}
        </>
      )}

      {preview && (
        <FilePreviewModal file={preview} onClose={() => setPreview(null)} />
      )}
    </div>
  );
};

export default ParsedFileCell;
