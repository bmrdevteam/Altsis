import i18n from "i18n";
import { DragEvent, useRef, useState } from "react";
import Svg from "assets/svg/Svg";
import { ALERT_ERROR } from "hooks/useAPIv2";
// 보드 양식의 첨부 카드·미리보기 창을 그대로 재사용한다
import DriveAttach from "components/drive/attach/DriveAttach";
import { isPictureName } from "components/drive/attach/attachFiles";
import FileAttachCard from "pages/boards/altBoard/FileAttachCard";
import FilePreviewModal from "pages/boards/altBoard/FilePreviewModal";
import {
  TFileCellItem,
  fileCellAcceptAttr,
  isImageFileCellItem,
  normalizeFileCellValue,
  resolveFileCellMax,
  validateFileCellUpload,
} from "../../functions/fileCell";
import { CellData } from "../../types";
import useFileCellStore from "./fileCellStore";
import PhotoViewer from "./PhotoViewer";
import useFormFileUrl from "./useFormFileUrl";
import style from "./parsedFileCell.module.scss";

type Props = {
  /** 저장된 값 (첨부 목록) */
  value: unknown;
  /** 양식에서 정한 칸 설정. required는 utils/syllabusRequired.ts가 검사한다. */
  cell: Pick<CellData, "fileAccept" | "maxFiles" | "align" | "required">;
  /** 있으면 업로드·삭제가 열린다 */
  onChange?: (items: TFileCellItem[]) => void;
  /** 표의 좁은 칸: 사진을 작게 나란히 두고, 더하기 단추는 그림만 보인다 */
  compact?: boolean;
};

/** 칸 안의 사진 한 장. 누르면 크게 본다. */
const PhotoTile = ({
  item,
  onOpen,
}: {
  item: TFileCellItem;
  onOpen: () => void;
}) => {
  const { url, failed } = useFormFileUrl(item);
  return (
    <button
      type="button"
      className={style.photo}
      onClick={onOpen}
      title={item.originalName}
      aria-label={i18n.t("editor:fileCell.enlarge", { name: item.originalName })}
    >
      {url ? (
        <img src={url} alt={item.originalName} loading="lazy" />
      ) : (
        <span className={style.photoStatus}>
          {i18n.t(failed ? "editor:fileCell.loadFailed" : "editor:fileCell.loading")}
        </span>
      )}
    </button>
  );
};

/**
 * 학습계획서(강의계획서) 등 양식 표의 파일셀.
 * 파일은 fileCellStore가 정한 곳(보통 양식 첨부)에 올리고, 셀 값에는 키 목록만 남긴다.
 */
const ParsedFileCell = ({ value, cell, onChange, compact = false }: Props) => {
  const { fileAccept: accept, maxFiles, align, required } = cell;
  const store = useFileCellStore();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<TFileCellItem[]>(() =>
    normalizeFileCellValue(value),
  );
  // 올리는 동안 지운 파일이 되살아나지 않게, 여러 개를 올릴 때도 지금 목록에 더한다
  const itemsRef = useRef(items);
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<TFileCellItem | null>(null);
  /** 크게 보고 있는 사진의 차례 */
  const [photoIndex, setPhotoIndex] = useState<number | null>(null);

  const editable = !!onChange;
  const max = resolveFileCellMax(maxFiles);

  const commit = (next: TFileCellItem[]) => {
    itemsRef.current = next;
    setItems(next);
    onChange?.(next);
    // EditorParser는 onInput으로 변경을 모은다. 업로드는 input 이벤트를
    // 내지 않으므로 같은 이벤트를 직접 올려 보낸다.
    rootRef.current?.dispatchEvent(new Event("input", { bubbles: true }));
  };

  const uploadFiles = async (files: File[]) => {
    if (!editable || !files.length) return;
    setUploading(true);
    try {
      for (const file of files) {
        const problem = validateFileCellUpload(file, {
          accept,
          currentCount: itemsRef.current.length,
          maxFiles: max,
        });
        if (problem) {
          alert(problem);
          break;
        }
        const uploaded = await store.upload(file);
        commit([...itemsRef.current, uploaded]);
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

  const indexed = items.map((item, index) => ({ item, index }));
  const images = indexed.filter(({ item }) => isImageFileCellItem(item));
  const others = indexed.filter(({ item }) => !isImageFileCellItem(item));

  if (!editable && !items.length) {
    return <div className={style.empty}>-</div>;
  }

  const photoOnly = accept === "image";
  const canAdd = editable && items.length < max;
  /** 더하기 단추를 사진과 나란히 둔다 */
  const addTile = photoOnly || compact;

  const addLabel = i18n.t(photoOnly ? "editor:fileCell.photo" : "editor:fileCell.file");
  const addButton = (
    <button
      type="button"
      className={addTile ? style.addPhoto : style.addFile}
      title={i18n.t("editor:fileCell.hint", { max })}
      aria-label={i18n.t(photoOnly ? "editor:fileCell.attachImage" : "editor:fileCell.attachFile")}
      aria-disabled={uploading}
      onClick={() => !uploading && inputRef.current?.click()}
      onDragOver={(e: DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onDrop={(e: DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (!uploading) uploadFiles(Array.from(e.dataTransfer.files));
      }}
    >
      {uploading ? (
        i18n.t("editor:fileCell.uploading")
      ) : (
        <>
          <Svg type="plus" width="20px" height="20px" />
          {!compact && addLabel}
        </>
      )}
    </button>
  );

  return (
    <div
      ref={rootRef}
      className={compact ? `${style.root} ${style.compact}` : style.root}
      style={{ textAlign: align as any }}
      tabIndex={-1}
      data-inputrequired={editable && required ? "true" : undefined}
      data-filecount={items.length}
    >
      {(images.length > 0 || (canAdd && addTile)) && (
        <div className={style.photos}>
          {images.map(({ item, index }, order) => (
            <div key={item.key} className={style.photoWrap}>
              <PhotoTile item={item} onOpen={() => setPhotoIndex(order)} />
              {editable && (
                <button
                  type="button"
                  className={style.remove}
                  onClick={() => removeAt(index)}
                  aria-label={i18n.t("editor:fileCell.deleteOf", { name: item.originalName })}
                >
                  <Svg type="x" width="16px" height="16px" />
                </button>
              )}
            </div>
          ))}
          {canAdd && addTile && addButton}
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

      {canAdd && (
        <>
          {!addTile && addButton}
          <input
            ref={inputRef}
            type="file"
            multiple={max - items.length > 1}
            accept={fileCellAcceptAttr(accept)}
            style={{ display: "none" }}
            onChange={(e) => uploadFiles(Array.from(e.target.files ?? []))}
          />
          {!uploading && (
            <DriveAttach
              max={max - items.length}
              accepts={(name) => !photoOnly || isPictureName(name)}
              onFiles={uploadFiles}
            />
          )}
        </>
      )}

      {photoIndex !== null && images[photoIndex] && (
        <PhotoViewer
          photos={images.map(({ item }) => item)}
          index={photoIndex}
          onMove={setPhotoIndex}
          onClose={() => setPhotoIndex(null)}
        />
      )}
      {preview && (
        <FilePreviewModal
          file={preview}
          signUrl={(view) => store.sign(preview, view)}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  );
};

export default ParsedFileCell;
