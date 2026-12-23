import i18n from "../../../../i18n";
import { CustomThemeColors } from "../../../../utils/themeGenerator";
import themeStyle from "../themeSettings.module.scss";

type Props = {
  colors: CustomThemeColors;
  /** 카드 썸네일용 작은 모양 */
  compact?: boolean;
};

/**
 * 테마 색으로 그린 작은 화면 견본. 실제 CSS 변수가 아니라 넘겨받은 색을 쓴다
 * (아직 고르지 않은 테마도 미리 볼 수 있게).
 */
const ThemeMockup = ({ colors, compact = false }: Props) => (
  <div
    className={`${themeStyle.mockup} ${
      compact ? themeStyle.mockupCompact : ""
    }`}
    style={{ backgroundColor: colors.backgroundColor }}
    aria-hidden
  >
    <aside
      className={themeStyle.mockupSidebar}
      style={{ backgroundColor: colors.componentColor }}
    >
      <div
        className={themeStyle.mockupNavItem}
        style={{ backgroundColor: colors.textColor }}
      />
      <div
        className={`${themeStyle.mockupNavItem} ${themeStyle.mockupNavActive}`}
        style={{ backgroundColor: colors.accentColor }}
      />
      <div
        className={themeStyle.mockupNavItem}
        style={{ backgroundColor: colors.textColor }}
      />
    </aside>
    <div className={themeStyle.mockupMain}>
      <div
        className={themeStyle.mockupCard}
        style={{ backgroundColor: colors.componentColor }}
      >
        <div
          className={themeStyle.mockupTitle}
          style={{ backgroundColor: colors.textColor }}
        />
        <div
          className={themeStyle.mockupBody}
          style={{ backgroundColor: colors.textColor, opacity: 0.35 }}
        />
        <div className={themeStyle.mockupRow}>
          {!compact && (
            <span
              className={themeStyle.mockupLink}
              style={{ color: colors.accentColor }}
            >
              {i18n.t("settings:theme.mockup.link")}
            </span>
          )}
          <span
            className={themeStyle.mockupChip}
            style={{ backgroundColor: colors.primaryColor, color: "#ffffff" }}
          >
            {compact ? "" : i18n.t("settings:theme.mockup.button")}
          </span>
          <span
            className={themeStyle.mockupDot}
            style={{ backgroundColor: colors.successColor }}
          />
          <span
            className={themeStyle.mockupDot}
            style={{ backgroundColor: colors.errorColor }}
          />
        </div>
      </div>
    </div>
  </div>
);

export default ThemeMockup;
