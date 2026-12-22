/**
 * 자료 목록의 한 줄(#2386). 보드 활동·문서 탭의 카드 줄과 같은 모양이다:
 * 왼쪽 아이콘, 이름, 그 아래 종류 꼬리표·출처·사람·날짜, 오른쪽 아이콘 단추.
 */
import Svg from "assets/svg/Svg";
import boardStyle from "pages/boards/altBoard/altBoard.module.scss";
import { TMaterial, TMaterialKind } from "types/material";
import {
  KIND_LABELS,
  formatDate,
  formatSize,
  sourceLabel,
} from "./materialView";
import style from "./materialList.module.scss";

type Props = {
  item: TMaterial;
  /** 전체 범위(출처에 보드 이름을 먼저 보인다) */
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

const LEAD_ICON: Record<TMaterialKind, string> = {
  file: "file",
  response: "description",
  alter: "sparkle",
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
  const source = sourceLabel(item, wide);
  const size = formatSize(item.size);
  /** 줄 안의 단추는 줄 전체의 「열기」와 겹치지 않게 한다. */
  const act = (run: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    run();
  };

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
        <div className={boardStyle.formCardLeadIcon} aria-hidden>
          <Svg type={LEAD_ICON[item.kind]} width="20px" height="20px" />
        </div>
        <div className={boardStyle.formCardLeft}>
          <div className={`${boardStyle.formCardTitle} ${style.rowTitle}`}>
            {item.name}
          </div>
          <div className={boardStyle.formCardMeta}>
            <span className={`${boardStyle.formCardBadge} ${style[item.kind]}`}>
              {KIND_LABELS[item.kind]}
            </span>
            {!picking && onOpenSource ? (
              <button
                type="button"
                className={style.sourceLink}
                onClick={act(onOpenSource)}
              >
                {source}
              </button>
            ) : (
              <span>{source}</span>
            )}
            {item.kind === "file" && item.person && <span>{item.person}</span>}
            <span>{formatDate(item.date, item.kind === "response")}</span>
            {size && <span>{size}</span>}
          </div>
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
