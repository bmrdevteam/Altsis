import { sentence } from "../messages/sentences.js";

/**
 * 결재·회람 칸 검사에서 알릴 말(응답 본문 `{ message, code, params }`).
 * 항목 이름이 있으면 「이름: 문장」(labelled…), 없으면 기본 낱말 「승인」「회람」이 든 종류(approvalField…·circulationField…)다.
 * 기본 낱말은 값으로 끼우지 않는다 — 영어 화면이 낱말까지 옮길 수 있게 종류를 가른다.
 * @param {{ label?: string }} field
 * @param {"approvalField"|"circulationField"} fallback 이름 없는 칸의 종류 머리
 * @param {string} tail 종류 꼬리(예: "ReadersMax")
 * @param {object} [params] 문장에 끼울 값
 */
export const lineIssue = (field, fallback, tail, params) =>
  field.label ? sentence(`labelled${tail}`, { label: field.label, ...params }) : sentence(`${fallback}${tail}`, params);
