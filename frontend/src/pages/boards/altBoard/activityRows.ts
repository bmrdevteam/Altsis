/** 활동 템플릿의 칸을 순서대로, 이름과 종류로 */
import { TTemplatePreviewRow } from "types/template";
import { orderedTemplateFields } from "./ActivityTemplateLook";
import { fieldTypeLabel } from "./formFieldLabel";

export const activityRows = (payload: any): TTemplatePreviewRow[] =>
  orderedTemplateFields(payload).map((field, index) => {
    const type = fieldTypeLabel(field?.type);
    const label = String(field?.label || "").trim();
    return { key: String(field?._id ?? index), label: label || type, meta: label ? type : undefined };
  });
