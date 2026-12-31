import { useTranslation } from "react-i18next";
import { NO_PRINT_CLASS } from "utils/printArea";
import frame from "../sheetFrame.module.scss";

export type TOutputView = "document" | "answers";
type Props = { value: TOutputView; onChange: (view: TOutputView) => void; /** 쓰는 화면이면 「답」 대신 「쓰기」이고 앞에 온다 */ writing?: boolean };

/** 낸 응답을 문서로 볼지 답으로 볼지 */
const OutputViewSwitch = ({ value, onChange, writing }: Props) => {
  const { t } = useTranslation("forms");
  const views: TOutputView[] = writing ? ["answers", "document"] : ["document", "answers"];
  return (
    <div className={`${frame.tabs} ${NO_PRINT_CLASS}`} role="group" aria-label={t("output.viewAria")}>
      {views.map((view) => (
        <button key={view} type="button" className={frame.tab} aria-pressed={view === value} onClick={() => onChange(view)}>
          {t(view === "document" ? "output.document" : writing ? "output.write" : "output.answers")}
        </button>
      ))}
    </div>
  );
};

export default OutputViewSwitch;
