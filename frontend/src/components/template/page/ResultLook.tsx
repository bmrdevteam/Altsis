/** 활동에 답이 모이면 어떤 표가 되는지. 예시 답 세 줄 */
import { useTranslation } from "react-i18next";
import { orderedTemplateFields } from "pages/boards/altBoard/ActivityTemplateLook";
import { answerOf } from "components/samples/examples/examples";
import type { TExamples } from "components/samples/examples/types";
import look from "components/template/look.module.scss";

const COLUMNS = 5;
const ROWS = [0, 1, 2];
/** 표에 답이 글로 보이지 않는 칸 */
const HIDDEN = ["content", "approval", "circulation", "signature", "file", "aiChat"];

const ResultLook = ({ payload, examples }: { payload: any; examples: TExamples }) => {
  const { t } = useTranslation("common");
  const all = orderedTemplateFields(payload);
  const fields = all.filter(({ type }) => !HIDDEN.includes(type)).slice(0, COLUMNS);
  const hasApproval = all.some(({ type }) => type === "approval");
  return (
    <div className={look.lookTableWrap}>
      <table className={`${look.lookTable} ${look.lookResult}`}>
        <thead>
          <tr>
            <th>{t("template.page.by")}</th>
            {fields.map((field, i) => (
              <th key={field._id ?? i}>{field.label}</th>
            ))}
            {hasApproval && <th>{t("template.page.approval")}</th>}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => (
            <tr key={row}>
              <td>{examples.people[row]}</td>
              {fields.map((field, i) => (
                <td key={field._id ?? i}>{answerOf(examples, field, row)}</td>
              ))}
              {hasApproval && <td>{t(row === 1 ? "template.page.waiting" : "template.page.approved")}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default ResultLook;
