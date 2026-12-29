/** 사본을 고치는 화면의 위쪽 줄: 뒤로 가기, 이름, 오른쪽에 저장 단추. */
import { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import style from "./copy.module.scss";

type Props = {
  title: string;
  onBack: () => void;
  children?: ReactNode;
  /** 안쪽 화면이 저장 단추를 그려 넣을 자리 */
  slotRef?: (el: HTMLElement | null) => void;
};

const CopyBar = ({ title, onBack, children, slotRef }: Props) => {
  const { t } = useTranslation("common");
  return (
    <header className={style.bar}>
      <button type="button" className={style.back} aria-label={t("template.copy.back")} onClick={onBack}>
        <Svg type="arrowLeft" width="20px" height="20px" />
      </button>
      <strong>{title}</strong>
      <span className={style.slot} ref={slotRef}>
        {children}
      </span>
    </header>
  );
};

export default CopyBar;
