/**
 * 활동의 「응답 수정」 규칙 한 줄. No DB.
 *
 * 「내가 낸 응답을 '봄'으로 고칠 수 있어?」에 응답 값은 읽었지만 수정 가능 여부는 「허용되어 있다면 …」처럼
 * 조건부로 답했다(#1159 37R ⑤). 활동 설정(allowResubmit·allowMultipleResponses·closeAt)이 결과에 없어
 * 모델이 짐작했다. 응답을 읽는 결과는 이 줄을 같이 실어, 고칠 수 있는지를 코드가 정한 값으로 답하게 한다.
 * 판정은 응답 저장(canRespondForm)과 같은 설정을 본다: 마감이 지나면 허용이어도 고칠 수 없다.
 */

import { seoulLabel } from "./wallTime.js";

/** @returns {{ canEdit: boolean, line: string }} */
export const responseEditRule = (form, now = new Date(), at = undefined) => {
  const settings = form?.settings || {};
  const closeAt = settings.closeAt ? new Date(settings.closeAt) : null;
  const closed = Boolean(closeAt && !Number.isNaN(closeAt.getTime()) && closeAt <= now);
  const allowed = Boolean(settings.allowResubmit);
  const canEdit = allowed && !closed;
  const rule = allowed ? "낸 응답 수정 허용" : "낸 응답 수정 꺼짐";
  const more = settings.allowMultipleResponses ? ", 여러 번 내기 허용" : "";
  const deadline = closeAt ? (closed ? `, 마감 지남(${seoulLabel(closeAt, at)})` : `, 마감 ${seoulLabel(closeAt, at)}`) : "";
  const verdict = canEdit ? "지금 낸 응답을 고칠 수 있습니다" : `지금 낸 응답을 고칠 수 없습니다(${closed && allowed ? "마감이 지남" : "활동 설정에서 응답 수정이 꺼짐"})`;
  return { canEdit, line: `응답 수정(활동 설정): ${rule}${more}${deadline} → ${verdict}.` };
};
