/** 「디자인」 탭의 「스타일」 단추. 샘플의 스타일을 입은 것에만 보인다 */
import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import ribbon from "components/editorRibbon/ribbon.module.scss";

type Props = {
  /** 입은 스타일의 이름표 */
  worn: string | null;
  /** 입은 스타일이 없어도 보인다(갈아입을 수 있는 홈페이지) */
  always?: boolean;
  open: boolean;
  onClick: () => void;
};

const LookButton = ({ worn, always, open, onClick }: Props) => {
  const { t } = useTranslation("editor");
  const { t: nameOf } = useTranslation("boards");
  if (!worn && !always) return null;
  const name = worn ? nameOf(`sample.look.${worn}` as "sample.look.indigo") : t("site.look.plain");
  return (
    <button type="button" className={ribbon.look} title={t("site.look.open")} aria-label={t("site.look.now", { name })} aria-expanded={open} onClick={onClick}>
      <Svg type="highlightColor" width="18px" height="18px" />
      {t("site.look.title")} <b>{name}</b>
    </button>
  );
};

export default LookButton;
