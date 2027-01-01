import i18n from "i18n";
import Svg from "assets/svg/Svg";
import FormIcon from "./FormIcon";
import type { FormIconName } from "./formIcons";
import style from "./altBoard.module.scss";
import head from "./builderHead.module.scss";

export type TResponseAction = {
  key: string;
  icon: FormIconName;
  label: string;
  shortLabel: string;
  onClick: () => void;
  disabled?: boolean;
  primary?: boolean;
  /** 좁은 화면에서는 다른 자리(제목 카드)에 있는 단추 */
  wideOnly?: boolean;
};

type Props = {
  /** 지금 못 쓰는 단추도 빼지 말고 disabled로 넘긴다: 빠지면 옆 단추가 그 자리로 와서 잘못 눌린다(#2651). */
  actions: TResponseAction[];
};

/** 단추 줄. 넓은 화면의 본문 옆에 붙고, 새 디자인은 머리 줄(ResponseHead) 안에 든다 */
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
          } ${action.wideOnly ? head.wideOnly : ""}`}
          onClick={action.onClick}
          disabled={action.disabled}
          title={action.label}
          aria-label={action.label}
        >
          <FormIcon name={action.icon} size={20} />
          <span className={style.railActionLabel}>{action.shortLabel}</span>
        </button>
      ))}
    </div>
  ) : null;

/** 새 디자인의 머리 줄: 뒤로와 단추. 문항이 길어도 「제출」이 늘 보이게 화면 위에 붙어 있다(builderHead.module.scss) */
export const ResponseHead = ({ actions, onBack }: Props & { onBack: () => void }) => (
  <div className={`${head.head} ${head.row} ${head.answer} ${style.noPrint}`}>
    <button
      type="button"
      className={`${style.backBtn} ${style.rendererCardBack} ${head.back}`}
      onClick={onBack}
      title={i18n.t("forms:builder.header.back")}
      aria-label={i18n.t("forms:builder.header.back")}
    >
      <Svg type="chevronLeft" width="18px" height="18px" />
      {i18n.t("forms:builder.header.backLabel")}
    </button>
    <div className={head.actions}>
      <ResponseActionRail actions={actions} />
    </div>
  </div>
);

/** 기본 디자인의 좁은 화면: 안내 카드 안의 단추 줄 */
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
