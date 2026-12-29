/**
 * @file 시작 양식을 적용한 결과(#2798): 들어간 것 · 건너뛴 것 · 실패한 것. 결과 없이 멈췄으면 어디서 멈췄는지.
 * 소유자의 학원 추가 창과 학원 관리자의 학교 추가 창(#2808)이 함께 쓴다.
 */
import i18n from "i18n";
import PackResult from "components/template/PackResult";
import { TStarterReport } from "types/template";
import style from "./starter.module.scss";

const StarterResult = ({ report }: { report?: TStarterReport }) =>
  report ? (
    <div className={style.result}>
      <div className={style.resultTitle}>
        {i18n.t("owner:starter.title")} · {report.template.title}
      </div>
      {report.stoppedAt && (
        <div className={style.stopped} role="alert">
          {i18n.t(`owner:starter.stopped.${report.stoppedAt}`)}
        </div>
      )}
      {report.result && <PackResult result={report.result} />}
    </div>
  ) : null;

export default StarterResult;
