/**
 * 자료 목록의 한 줄(#2386). 보드 활동·문서 탭의 카드 줄과 같은 틀이다:
 * 왼쪽에 유형 아이콘(이미지는 그 그림), 이름, 그 아래에 위치(누르면 그곳으로 간다), 맨 아래에 사람·날짜·크기.
 */
import { useState } from "react";
import Svg from "assets/svg/Svg";
import boardStyle from "pages/boards/altBoard/altBoard.module.scss";
import { TMaterial, TMaterialFileType } from "types/material";
import { formatDate, formatSize, locationParts } from "./materialView";
import style from "./materialList.module.scss";

type Props = {
  item: TMaterial;
  /** 전체 범위(위치에 보드 이름을 먼저 보인다) */
  wide: boolean;
  /** 고르기 모드: 줄 단추 없이 고르기만 한다 */
  picking: boolean;
  copied: boolean;
  onOpen: () => void;
  /** 없으면 그 단추·링크를 그리지 않는다 */
  onOpenSource?: () => void;
  onCopyLink?: () => void;
  onExport?: () => void;
  onHide?: () => void;
};

type TLook = { icon?: string; label?: string; tone: string };

/** 유형마다 다른 그림과 색. PDF는 글자가 더 빨리 읽힌다. */
const FILE_LOOK: Record<TMaterialFileType, TLook> = {
  image: { icon: "image", tone: style.toneSuccess },
  pdf: { label: "PDF", tone: style.toneError },
  doc: { icon: "article", tone: style.toneInfo },
  sheet: { icon: "table", tone: style.toneSuccess },
  slide: { icon: "dashboard", tone: style.toneWarning },
  other: { icon: "file", tone: style.toneNeutral },
};
const RESPONSE_LOOK: TLook = { icon: "list_check", tone: style.toneInfo };

const lookOf = (item: TMaterial): TLook =>
  item.kind === "response"
    ? RESPONSE_LOOK
    : FILE_LOOK[item.fileType ?? "other"];

const PLACE_ICON: Record<TMaterial["source"]["type"], string> = {
  chat: "chatBubble",
  post: "article",
  form: "list_check",
};

const MaterialRow = ({
  item,
  wide,
  picking,
  copied,
  onOpen,
  onOpenSource,
  onCopyLink,
  onExport,
  onHide,
}: Props) => {
  const look = lookOf(item);
  // 그림을 못 불러오면(주소가 끝났거나 브라우저가 못 여는 형식) 아이콘으로 돌아간다.
  const [thumbnailFailed, setThumbnailFailed] = useState(false);
  const thumbnail = thumbnailFailed ? undefined : item.thumbnailUrl;
  const where = locationParts(item, wide).join(" › ");
  const details = [
    item.kind === "response" ? "내 응답" : item.person,
    formatDate(item.date, item.kind === "response"),
    formatSize(item.size),
  ].filter(Boolean);
  /** 줄 안의 단추는 줄 전체의 「열기」와 겹치지 않게 한다. */
  const act = (run: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    run();
  };
  const place = (
    <>
      <Svg type={PLACE_ICON[item.source.type]} width="14px" height="14px" />
      <span className={style.locationText}>{where}</span>
    </>
  );

  return (
    <div
      className={`${boardStyle.formCard} ${boardStyle.formCardInteractive}`}
      role="button"
      tabIndex={0}
      title={item.name}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
    >
      <div className={boardStyle.formCardMain}>
        <div
          className={`${boardStyle.formCardLeadIcon} ${look.tone} ${
            thumbnail ? style.leadThumbnail : ""
          }`}
          aria-hidden
        >
          {thumbnail ? (
            <img
              className={style.thumbnail}
              src={thumbnail}
              alt=""
              loading="lazy"
              decoding="async"
              onError={() => setThumbnailFailed(true)}
            />
          ) : look.icon ? (
            <Svg type={look.icon} width="20px" height="20px" />
          ) : (
            <span className={style.leadLabel}>{look.label}</span>
          )}
        </div>
        <div className={boardStyle.formCardLeft}>
          <div className={`${boardStyle.formCardTitle} ${style.rowTitle}`}>
            {item.name}
          </div>
          {!picking && onOpenSource ? (
            <button
              type="button"
              className={`${style.location} ${style.locationLink}`}
              title={`${where}(으)로 이동`}
              onClick={act(onOpenSource)}
            >
              {place}
            </button>
          ) : (
            <div className={style.location}>{place}</div>
          )}
          <div className={style.details}>{details.join(" · ")}</div>
        </div>
      </div>
      {!picking && (onCopyLink || onExport || onHide) && (
        <div className={boardStyle.formCardRight}>
          {onCopyLink && (
            <button
              type="button"
              className={boardStyle.formCardIconBtn}
              title={copied ? "복사됨" : "링크 복사"}
              aria-label={`${item.name} 링크 복사`}
              onClick={act(onCopyLink)}
            >
              <Svg
                type={copied ? "check" : "link"}
                width="20px"
                height="20px"
              />
            </button>
          )}
          {onExport && (
            <button
              type="button"
              className={boardStyle.formCardIconBtn}
              title="내보내기"
              aria-label={`${item.name} 내보내기`}
              onClick={act(onExport)}
            >
              <Svg type="download" width="20px" height="20px" />
            </button>
          )}
          {onHide && (
            <button
              type="button"
              className={boardStyle.formCardIconBtn}
              title="삭제"
              aria-label={`${item.name} 삭제`}
              onClick={act(onHide)}
            >
              <Svg type="trash" width="20px" height="20px" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default MaterialRow;
