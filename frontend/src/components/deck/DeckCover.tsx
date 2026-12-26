import { useTranslation } from "react-i18next";
import style from "./deck.module.scss";

type Props = { failed: boolean; onRetry: () => void };

/** 발표를 여는 동안, 그리고 열지 못했을 때 */
const DeckCover = ({ failed, onRetry }: Props) => {
  const { t } = useTranslation("editor");
  return (
    <div className={style.cover} role={failed ? "alert" : undefined}>
      {t(failed ? "slides.engineFailed" : "mode.opening")}
      {failed && (
        <button type="button" onClick={onRetry}>
          {t("sheet.retry")}
        </button>
      )}
    </div>
  );
};

export default DeckCover;
