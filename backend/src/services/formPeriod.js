/**
 * 활동 기간(시작·마감). 활동 만들기·고치기, 템플릿·파일로 만들기, 웹 앱, Alter 설정이 같은 규칙을 쓴다.
 */
import { sentence } from "../messages/sentences.js";

/**
 * 비운 시작·마감(null·"")은 지우고, 시작이 마감보다 앞서는지 본다.
 * 화면은 비운 칸을 null로 보낸다 — undefined는 JSON에서 빠져 저장된 날짜가 그대로 남는다.
 * @param {{ openAt?: unknown, closeAt?: unknown }} [settings] 제자리에서 고친다
 * @returns {{ message: string, code: string }|null} 거절할 때의 응답 본문
 */
export const settleFormPeriod = (settings) => {
  if (!settings) return null;
  for (const key of ["openAt", "closeAt"]) {
    if (settings[key] === null || settings[key] === "") settings[key] = undefined;
  }
  const { openAt, closeAt } = settings;
  return openAt && closeAt && new Date(openAt) >= new Date(closeAt) ? sentence("formPeriodOrder") : null;
};
