/** 활동 칸의 조건부 표시: 지금까지의 답으로 그 칸이 보이는지. 서버(services/altForms.js)와 같은 규칙이다. */
import type { TAltFormField } from "types/altForm";
import { systemVariableValue } from "./systemVariables";

const evaluateCondition = (
  condition: { fieldId: string; operator: string; value: any },
  data: Record<string, any>
): boolean => {
  const fieldValue = condition.fieldId.startsWith("_system_")
    ? systemVariableValue(condition.fieldId)
    : data[condition.fieldId];
  switch (condition.operator) {
    case "equals":
      return String(fieldValue ?? "") === String(condition.value ?? "");
    case "notEquals":
      return String(fieldValue ?? "") !== String(condition.value ?? "");
    case "contains":
      return String(fieldValue ?? "").includes(String(condition.value ?? ""));
    case "before": // 아직 고르지 않은 날짜는 앞뒤가 없다(#2586). 서버 services/altForms.js와 같은 규칙
      return String(fieldValue ?? "") !== "" && String(fieldValue) < String(condition.value ?? "");
    case "after":
      return String(fieldValue ?? "") !== "" && String(fieldValue) > String(condition.value ?? "");
    case "isEmpty":
      return (
        fieldValue === undefined ||
        fieldValue === null ||
        fieldValue === "" ||
        (Array.isArray(fieldValue) && fieldValue.length === 0)
      );
    case "isNotEmpty":
      return !(
        fieldValue === undefined ||
        fieldValue === null ||
        fieldValue === "" ||
        (Array.isArray(fieldValue) && fieldValue.length === 0)
      );
    default:
      return true;
  }
};

export const isFieldVisible = (
  field: Pick<TAltFormField, "displayCondition">,
  data: Record<string, any>
): boolean => {
  const dc = field.displayCondition;
  if (!dc?.enabled || !dc.conditions.length) return true;

  if (dc.logic === "or") {
    return dc.conditions.some((c) => evaluateCondition(c, data));
  }
  return dc.conditions.every((c) => evaluateCondition(c, data));
};
