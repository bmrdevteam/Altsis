/** 시트와 발표의 도구 줄에 놓는 「스타일」 단추. 견본의 스타일을 입은 것에만 보인다 */
import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import { keepSelection } from "components/sitePage/SiteButton";
import bar from "components/sitePage/sitePage.module.scss";
import type { TLookId } from "./looks";

type Props = { worn: TLookId | null; open: boolean; onClick: () => void };

const LookButton = ({ worn, open, onClick }: Props) => {
  const { t } = useTranslation("editor");
  const { t: nameOf } = useTranslation("boards");
  if (!worn) return null;
  const name = nameOf(`sample.look.${worn}`);
  return (
    <button
      type="button"
      className={bar.looks}
      title={t("site.look.open")}
      aria-label={t("site.look.now", { name })}
      aria-expanded={open}
      onMouseDown={keepSelection}
      onClick={onClick}
    >
      <Svg type="highlightColor" width="18px" height="18px" />
      {t("site.look.title")} <b>{name}</b>
    </button>
  );
};

export default LookButton;
