import i18n from "i18n";
import style from "./altBoard.module.scss";

type Props = { checked: boolean; disabled?: boolean; /** 풀면 답하지 않은 것과 같다 */ onChange: (next: true | "") => void };

/** 체크 하나로 답하는 칸. 물음이 곧 문장(「약속을 함께 읽었습니다」)이라 옆에는 「예」만 적는다 */
const TickField = ({ checked, disabled, onChange }: Props) => (
  <label className={style.choiceOption}>
    <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked || "")} />
    {i18n.t("forms:approvalView.yes")}
  </label>
);

export default TickField;
