import { pastResponsesLabel, type TPastResponses } from "./usePastResponses";
import style from "../Alter.module.scss";

export type { TPastResponses };

/** 응답 초안 설정의 「지난 응답 N건」 켜고 끄기. 참고할 응답이 없으면 그리지 않는다. */
const PastResponsesRow = ({ past }: { past?: TPastResponses }) =>
  past && past.count > 0 ? (
    <label className={style.refRow}>
      <input type="checkbox" checked={past.use} onChange={(e) => past.setUse(e.target.checked)} />
      <span>{pastResponsesLabel(past.count)}</span>
    </label>
  ) : null;

export default PastResponsesRow;
