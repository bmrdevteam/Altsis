import { useTranslation } from "react-i18next";
import { TAltFormField } from "types/altForm";
import style from "./altBoard.module.scss";
import { fileAnswerLabel } from "./formDocLink";
import { formatReadableValue } from "./formFieldDisplay";

/** 문항이 없으니 형식을 모른다. 값의 모양을 보고 읽히는 글로 바꾸고, 모르는 모양은 그대로 보인다. */
const orphanText = (value: unknown): string => {
  if (value == null || value === "") return "";
  if (Array.isArray(value)) return value.map(orphanText).filter(Boolean).join(", ");
  return fileAnswerLabel(value) || formatReadableValue(value) || JSON.stringify(value);
};

/** 양식에서 지운 문항의 답(양식에 없는 data 키). 문항을 지워도 받은 답은 서버에 남는다. */
export const orphanAnswersOf = (fields: Pick<TAltFormField, "_id">[], data?: Record<string, unknown> | null) => {
  const fieldIds = new Set(fields.map((field) => String(field._id)));
  return Object.entries(data || {})
    .filter(([key]) => key && !key.startsWith("_") && !fieldIds.has(key))
    .map(([key, value]) => ({ key, text: orphanText(value) }))
    .filter((answer) => answer.text);
};

/** 지운 문항의 답 모음 「이전 응답」. 남은 답이 없으면 그리지 않는다. */
const OrphanAnswers = ({ fields, data }: { fields: Pick<TAltFormField, "_id">[]; data?: Record<string, unknown> | null }) => {
  const { t } = useTranslation("forms");
  const answers = orphanAnswersOf(fields, data);
  if (!answers.length) return null;
  return (
    <div className={style.orphanResponses}>
      <div className={style.orphanResponsesTitle}>{t("renderer.orphan.title")}</div>
      <p className={style.orphanResponsesHint}>{t("renderer.orphan.hint")}</p>
      {answers.map(({ key, text }) => (
        <div key={key} className={style.questionItem}>
          <div className={style.questionLabel}>
            <span className={style.questionLabelText}>{t("renderer.orphan.deleted")}</span>
          </div>
          <div className={style.orphanValue}>{text}</div>
        </div>
      ))}
    </div>
  );
};

export default OrphanAnswers;
