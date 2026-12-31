/** 활동마다 정하는 AI 사용 범위. 서버의 뜻(backend/src/utils/formAiUse.js)과 같다. */
import { TAiUse, TAiUsePlace, TAltForm, TAltFormField } from "types/altForm";

export const AI_USE_LEVELS: TAiUse["level"][] = ["free", "part", "none"];
export const AI_USE_PLACES: TAiUsePlace[] = ["search", "ideas", "spelling", "translate"];

/** 이 활동이 학생에게 AI를 닫았는지 */
export const isAiForbidden = (form?: Pick<TAltForm, "settings"> | null) => form?.settings?.aiUse?.level === "none";

/** 「AI를 쓴 곳 적기」가 더한 문항. 이름을 고쳐도 알아본다. */
export const isAiReportField = (field: TAltFormField) => field.validation?.aiReport === true;
export const withAiReport = (field: TAltFormField, label: string): TAltFormField => ({ ...field, label, validation: { ...field.validation, aiReport: true } });

/** 단계를 고른다. 같은 단계를 다시 누르면 정하지 않은 것으로 돌아간다. */
export const pickAiUse = (now: TAiUse | null | undefined, level: TAiUse["level"]): TAiUse | null => (now?.level === level ? null : { ...now, level });

export const toggleAiPlace = (now: TAiUse, place: TAiUsePlace): TAiUse => ({
  ...now,
  can: AI_USE_PLACES.filter((one) => (one === place) !== Boolean(now.can?.includes(one))),
});
