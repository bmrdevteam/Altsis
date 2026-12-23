/**
 * 자료 목록의 한 줄(#2386). 보드 활동·문서 탭의 카드 줄과 같은 틀이다:
 * 왼쪽에 유형 아이콘(이미지는 그 그림), 이름, 그 아래에 위치(누르면 그곳으로 간다), 맨 아래에 사람·날짜·크기.
 */
import i18n from "i18n";
import { useState } from "react";
import Svg from "assets/svg/Svg";
import boardStyle from "pages/boards/altBoard/altBoard.module.scss";
import { TMaterial, TMaterialFileType } from "types/material";
import { KIND_TONES } from "./materialTones";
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

/** 유형마다 다른 그림. PDF는 글자가 더 빨리 읽힌다. 색은 필터 칩과 같다(materialTones). */
const FILE_ICON: Record<TMaterialFileType, string | undefined> = {
  image: "image",
  pdf: undefined,
  doc: "article",
  sheet: "table",
  slide: "dashboard",
  other: "file",
};

const lookOf = (item: TMaterial): TLook => {
  if (item.kind === "response") {
    return { icon: "list_check", tone: KIND_TONES.response };
  }
  const type = item.fileType ?? "other";
  const icon = FILE_ICON[type];
  return { icon, label: icon ? undefined : "PDF", tone: KIND_TONES[type] };
};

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
    item.kind === "response" ? i18n.t("common:ui.material.myResponse") : item.person,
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
          className={`${boardStyle.formCardLeadIcon} ${style.lead} ${look.tone} ${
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
              title={i18n.t("common:ui.material.goTo", { where })}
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
              title={copied ? i18n.t("common:ui.material.copiedShort") : i18n.t("common:ui.material.copyLink")}
              aria-label={i18n.t("common:ui.material.copyLinkAria", { name: item.name })}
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
              title={i18n.t("common:ui.material.export")}
              aria-label={i18n.t("common:ui.material.exportAria", { name: item.name })}
              onClick={act(onExport)}
            >
              <Svg type="download" width="20px" height="20px" />
            </button>
          )}
          {onHide && (
            <button
              type="button"
              className={boardStyle.formCardIconBtn}
              title={i18n.t("common:ui.material.delete")}
              aria-label={i18n.t("common:ui.material.deleteAria", { name: item.name })}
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
