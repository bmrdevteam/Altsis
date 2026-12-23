import i18n from "i18n";

/**
 * 예약을 건너뛴 까닭. 서버가 고정 문장으로 저장한다(backend services/alterScheduleTime.js의 skipReasonForCode).
 * 저장 값은 그대로 두고 그릴 때만 본다: 한국어 화면은 저장된 글 그대로,
 * 다른 언어는 정확히 그 문장일 때만 사전의 글로. Alter가 쓴 실행 결과 요약은 그대로다.
 * 아래 한국어는 서버와 글자로 맞춘 값이다(화면 문구가 아니다).
 */
const SKIP_KEYS = {
  "AI가 꺼져 있어 건너뛰었습니다.": "settings:routine.skip.aiOff",
  "오늘 사용량을 초과해 건너뛰었습니다.": "settings:routine.skip.usage",
  "선생님이 아니어서 건너뛰었습니다.": "settings:routine.skip.notTeacher",
  "사용자를 찾을 수 없어 건너뛰었습니다.": "settings:routine.skip.userMissing",
  "학기를 찾을 수 없어 건너뛰었습니다.": "settings:routine.skip.seasonMissing",
  "실행 조건이 맞지 않아 건너뛰었습니다.": "settings:routine.skip.conditions",
} as const;

export const SKIP_SENTENCES = Object.keys(SKIP_KEYS) as (keyof typeof SKIP_KEYS)[];

export function shownRoutineSummary(summary?: string | null): string {
  const text = String(summary ?? "");
  if ((i18n.language || "ko").startsWith("ko")) return text;
  const key = SKIP_KEYS[text as keyof typeof SKIP_KEYS];
  return key ? i18n.t(key) : text;
}
