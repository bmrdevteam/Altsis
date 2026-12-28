import { useTranslation } from "react-i18next";
import style from "./hwp.module.scss";

type Props = { failed: boolean; /** 고치지 못하게 잠근 문서 */ locked?: boolean; onRetry: () => void };

/** 한글 문서를 여는 동안, 그리고 열지 못했을 때 */
const HwpCover = ({ failed, locked, onRetry }: Props) => {
  const { t } = useTranslation("editor");
  return (
    <div className={style.cover} role={failed ? "alert" : "status"}>
      {t(locked ? "hwp.locked" : failed ? "hwp.engineFailed" : "mode.opening")}
      {failed && !locked && (
        <button type="button" onClick={onRetry}>
          {t("sheet.retry")}
        </button>
      )}
    </div>
  );
};

export default HwpCover;
