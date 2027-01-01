import type { ReactNode, RefObject } from "react";
import { useTranslation } from "react-i18next";
import Button from "components/button/Button";
import Svg from "assets/svg/Svg";
import { NO_PRINT_CLASS, printArea } from "utils/printArea";
import OutputViewSwitch, { TOutputView } from "./OutputViewSwitch";
import style from "./output.module.scss";

type Props = {
  view: TOutputView;
  onView: (view: TOutputView) => void;
  /** 인쇄할 문서를 담은 요소 */
  paperRef: RefObject<HTMLElement>;
  title: string;
  children?: ReactNode;
};

/** 문서 위의 줄: 보기 전환, 인쇄, 그 화면의 단추 */
const OutputBar = ({ view, onView, paperRef, title, children }: Props) => {
  const { t } = useTranslation("forms");
  return (
    <div className={`${style.bar} ${style.stickyBar} ${NO_PRINT_CLASS}`}>
      <OutputViewSwitch value={view} onChange={onView} />
      {view === "document" && (
        <Button type="ghost" ariaLabel={t("output.print")} onClick={() => printArea(paperRef.current?.querySelector<HTMLElement>("[data-output-paper]"), { title })}>
          <Svg type="print" width="18px" height="18px" />
        </Button>
      )}
      <span className={style.push} />
      {children}
    </div>
  );
};

export default OutputBar;
