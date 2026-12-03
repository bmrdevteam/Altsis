import type { ReactNode } from "react";
import Button from "components/button/Button";
import style from "./altBoard.module.scss";
import { ActivityGlyph, MenuIcon } from "./activityGlyph";
import { FaceIcon } from "./activityFace";

type Props = {
  icon: FaceIcon | MenuIcon;
  kicker: string;
  /** hot: 오늘 마감, mid: D-1·D-2 */
  urgency?: "hot" | "mid";
  title: ReactNode;
  doc?: ReactNode;
  badges?: string[];
  meta?: string;
  actionLabel: string;
  cardTitle?: string;
  onOpen: () => void;
};

const kickerToneClass = {
  hot: style.nowKickerUrgent,
  mid: style.nowKickerSoon,
};

/** 지금 해야 할 것 카드. 결재·승인 확인·채점·미제출이 같은 모양을 쓴다. */
const NowCard = ({
  icon,
  kicker,
  urgency,
  title,
  doc,
  badges = [],
  meta,
  actionLabel,
  cardTitle,
  onOpen,
}: Props) => (
  <div
    className={style.nowCard}
    title={cardTitle}
    onClick={onOpen}
    role="button"
    tabIndex={0}
    onKeyDown={(e) => {
      if (e.target !== e.currentTarget) return;
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onOpen();
      }
    }}
  >
    <span className={style.nowTile} data-hue={icon}>
      <ActivityGlyph name={icon} size={18} />
    </span>
    <div className={style.nowBody}>
      <div
        className={`${style.nowKicker} ${
          urgency ? kickerToneClass[urgency] : ""
        }`}
      >
        {kicker}
      </div>
      <b className={style.nowTitle}>{title}</b>
      {doc && <div className={style.nowDoc}>{doc}</div>}
      {badges.length > 0 && (
        <div className={style.nowBadges}>
          {badges.map((badge) => (
            <span key={badge} className={style.badge}>
              {badge}
            </span>
          ))}
        </div>
      )}
      <div className={style.nowFoot}>
        <span className={style.nowMeta}>{meta}</span>
        <Button
          type="ghost"
          className={style.ghostBtn}
          onClick={(e: { stopPropagation: () => void }) => {
            e.stopPropagation();
            onOpen();
          }}
        >
          {actionLabel}
        </Button>
      </div>
    </div>
  </div>
);

export default NowCard;
