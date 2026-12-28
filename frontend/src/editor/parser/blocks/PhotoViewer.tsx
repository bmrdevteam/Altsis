import i18n from "i18n";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import Svg from "assets/svg/Svg";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { TFileCellItem } from "../../functions/fileCell";
import useFormFileUrl from "./useFormFileUrl";
import style from "./photoViewer.module.scss";

type Props = {
  photos: TFileCellItem[];
  index: number;
  onMove: (index: number) => void;
  onClose: () => void;
};

const Photo = ({ item }: { item: TFileCellItem }) => {
  const { url, failed } = useFormFileUrl(item);
  return url ? (
    <img className={style.photo} src={url} alt={item.originalName} />
  ) : (
    <p className={style.status}>
      {i18n.t(failed ? "editor:fileCell.loadFailed" : "editor:fileCell.loading")}
    </p>
  );
};

/** 파일셀의 사진을 화면 가득 보이고 앞뒤로 넘긴다 */
const PhotoViewer = ({ photos, index, onMove, onClose }: Props) => {
  const { FileAPI } = useAPIv2();
  const rootRef = useRef<HTMLDivElement>(null);
  const item = photos[index];
  const hasPrev = index > 0;
  const hasNext = index < photos.length - 1;

  // 열면 초점을 옮기고, 닫으면 눌렀던 사진으로 돌려준다
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    rootRef.current?.focus();
    return () => opener?.focus?.();
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") onClose();
    else if (e.key === "ArrowLeft" && hasPrev) onMove(index - 1);
    else if (e.key === "ArrowRight" && hasNext) onMove(index + 1);
    else return;
    e.stopPropagation();
  };

  const download = async () => {
    try {
      const { preSignedUrl } = await FileAPI.RSignedUrlDocument({
        query: { key: item.key, fileName: item.originalName },
      });
      const anchor = document.createElement("a");
      anchor.href = preSignedUrl;
      anchor.download = item.originalName;
      anchor.rel = "noopener noreferrer";
      anchor.click();
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  return createPortal(
    <div
      ref={rootRef}
      className={style.viewer}
      role="dialog"
      aria-modal="true"
      aria-label={item.originalName}
      tabIndex={-1}
      onKeyDown={onKeyDown}
    >
      <div className={style.bar}>
        <span>{`${index + 1} / ${photos.length}`}</span>
        <div className={style.actions}>
          <button type="button" className={style.text} onClick={download}>
            {i18n.t("forms:misc.preview.download")}
          </button>
          <button
            type="button"
            className={style.icon}
            onClick={onClose}
            aria-label={i18n.t("editor:c.close")}
          >
            <Svg type="x" width="24px" height="24px" />
          </button>
        </div>
      </div>
      <div className={style.stage} onClick={(e) => e.target === e.currentTarget && onClose()}>
        <Photo key={item.key} item={item} />
      </div>
      <div className={style.bar}>
        <button
          type="button"
          className={style.icon}
          disabled={!hasPrev}
          onClick={() => onMove(index - 1)}
          aria-label={i18n.t("editor:find.prev")}
        >
          <Svg type="chevronLeft" width="24px" height="24px" />
        </button>
        <span className={style.name}>{item.originalName}</span>
        <button
          type="button"
          className={style.icon}
          disabled={!hasNext}
          onClick={() => onMove(index + 1)}
          aria-label={i18n.t("editor:find.next")}
        >
          <Svg type="chevronRight" width="24px" height="24px" />
        </button>
      </div>
    </div>,
    document.body,
  );
};

export default PhotoViewer;
