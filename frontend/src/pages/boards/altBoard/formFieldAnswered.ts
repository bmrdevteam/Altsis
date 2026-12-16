import { TAltFormField } from "types/altForm";
import { getCirculationConfig, getRequiredApprovalError } from "utils/approvalLine";
import { isAiChatRequiredMet } from "./formAiChat";
import { isFileAnswerFile, isFileAnswerLink } from "./formDocLink";
import { isSpecialAnswerFilled } from "./formSpecialAnswer";

/** 목차에 ✓를 붙일 만큼 답했는지. 제출 검사(validate)의 필수 조건과 같은 기준. */
export const isFieldAnswered = (field: TAltFormField, value: any): boolean => {
  switch (field.type) {
    case "docResponse": {
      const template = (field.content ?? "").trim();
      const answer = String(value ?? field.content ?? "").trim();
      return !!answer && (!template || answer !== template);
    }
    case "aiChat":
      return isAiChatRequiredMet(value);
    case "approval":
      return !getRequiredApprovalError(field, value);
    case "circulation":
      if (getCirculationConfig(field).mode === "fixed") return true;
      return (
        Array.isArray(value) &&
        value.some((u: { userId?: string }) => u?.userId)
      );
    case "file":
      return (
        Array.isArray(value) &&
        value.some((item) => isFileAnswerFile(item) || isFileAnswerLink(item))
      );
    case "link":
      return !!value?.url?.trim();
    case "userSelect":
      return !!value?.userId;
    case "signature":
    case "drawing":
    case "location":
      return !!isSpecialAnswerFilled(field.type, value);
    default:
      if (Array.isArray(value)) return value.length > 0;
      return value !== undefined && value !== null && value !== "";
  }
};
