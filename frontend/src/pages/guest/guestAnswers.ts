import type { TGuestAnswers, TGuestField } from "hooks/useGuestAPI";
import { isFieldVisible } from "pages/boards/altBoard/fieldVisible";

export const isBlank = (value: unknown) => value === undefined || value === null || value === "" || value === false || (Array.isArray(value) && value.length === 0) || (typeof value === "string" && !value.trim());

/** 지금까지의 답으로 보이는 칸 */
export const shownFields = (fields: TGuestField[], answers: TGuestAnswers) => fields.filter((field) => isFieldVisible(field, answers));

/** 아직 비어 있는 첫 필수 칸 */
export const firstMissing = (fields: TGuestField[], answers: TGuestAnswers) =>
  shownFields(fields, answers).find((field) => field.type !== "content" && field.required && isBlank(answers[field._id]));
