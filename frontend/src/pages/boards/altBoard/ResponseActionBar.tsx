import i18n from "i18n";
import style from "./altBoard.module.scss";

export type TResponseAction = {
  key: string;
  icon: string;
  label: string;
  shortLabel: string;
  onClick: () => void;
  disabled?: boolean;
  primary?: boolean;
};

type Props = {
  /** 지금 못 쓰는 단추도 빼지 말고 disabled로 넘긴다: 빠지면 옆 단추가 그 자리로 와서 잘못 눌린다(#2651). */
  actions: TResponseAction[];
};

/** 넓은 화면: 본문 옆(새 디자인은 아래)에 붙는 단추 줄 */
export const ResponseActionRail = ({ actions }: Props) =>
  actions.length > 0 ? (
    <div
      className={`${style.formActionRail} ${style.noPrint}`}
      role="toolbar"
      aria-label={i18n.t("forms:renderer.action.aria")}
    >
      {actions.map((action) => (
        <button
          key={action.key}
          type="button"
          className={`${style.railActionBtn} ${
            action.primary ? style.railActionBtnPrimary : ""
          }`}
          onClick={action.onClick}
          disabled={action.disabled}
          title={action.label}
          aria-label={action.label}
        >
          <span
            className="material-symbols-outlined"
            style={{ fontSize: 20, lineHeight: 1 }}
            aria-hidden
          >
            {action.icon}
          </span>
          <span className={style.railActionLabel}>{action.shortLabel}</span>
        </button>
      ))}
    </div>
  ) : null;

/** 좁은 화면: 안내 카드 안의 단추 줄 */
export const ResponseBannerActions = ({ actions }: Props) =>
  actions.length > 0 ? (
    <div
      className={`${style.reviewBannerActions} ${style.noPrint} ${style.hideWhenRail}`}
    >
      {actions.map((action) => (
        <button
          key={action.key}
          type="button"
          className={`${style.reviewReuseBtn} ${
            action.primary ? style.reviewReuseBtnPrimary : ""
          }`}
          onClick={action.onClick}
          disabled={action.disabled}
          title={action.label}
        >
          {action.primary ? action.label : action.shortLabel}
        </button>
      ))}
    </div>
  ) : null;
