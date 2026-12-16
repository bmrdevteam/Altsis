/**
 * 오늘 내 Alt 사용량·일일 한도를 턴 앞 사실로 둔다(#1380).
 *
 * 화면 아래 상태(「오늘 112 / 10,000 Alt」)와 학교 관리 AI 탭의 「사용자 일일 Alt 한도」는 같은 서비스
 * services/aiUsageQuota.js getMyAiUsage가 낸다. Alter는 이 값을 읽는 길이 없어 대시보드의 7일·아카데미 전체
 * 수치를 오늘 사용량처럼 답하고 「한도 정보가 없다」고 했다. 묻는 말에만 같은 서비스로 읽어 코드가 남은 양까지 셈한다.
 * 정규식 대신 낱말 목록(#870 래칫).
 */

const USAGE_WORDS = ["사용량", "한도", "남은", "얼마나 썼", "얼마나 사용", "몇 alt", "리밋", "limit", "usage"];
const ALT_WORDS = ["alt", "알트", "토큰", "ai 사용", "ai를 얼마나", "ai 얼마나", "alter 사용"];

/** Alt(AI) 사용량이나 한도를 묻는 말인가. 강의실 사용량 같은 말은 Alt·토큰 낱말이 없어 빠진다. */
export const asksMyAiUsage = (message = "") => {
  const text = String(message || "").toLowerCase();
  return USAGE_WORDS.some((word) => text.includes(word)) && ALT_WORDS.some((word) => text.includes(word));
};

/** 화면 표시와 같은 모양: 100 미만은 소수 한 자리, 그 위는 반올림·천 단위 쉼표. */
export const formatAlts = (value) => {
  const n = Number(value) || 0;
  return n >= 100 ? Math.round(n).toLocaleString("ko-KR") : String(Math.round(n * 10) / 10);
};

/** getMyAiUsage 결과 → 턴 앞 사실 한 덩어리. */
export const myAiUsageNote = (usage) => {
  if (!usage || !Number.isFinite(Number(usage.usedAlts))) return "";
  const used = `오늘 로그인한 사용자 본인의 Alt 사용량: ${formatAlts(usage.usedAlts)} Alt(요청 ${Number(usage.requests) || 0}건). 화면 아래 「오늘 … Alt」 상태와 같은 값입니다.`;
  const limit =
    usage.limitEnabled && usage.limitAlts != null
      ? `사용자 일일 Alt 한도(학교 관리 「AI」 탭): ${formatAlts(usage.limitAlts)} Alt, 오늘 남은 양: ${formatAlts(usage.remainingAlts)} Alt.`
      : "사용자 일일 Alt 한도는 꺼져 있습니다(학교 관리 「AI」 탭). 한도가 없으니 남은 양도 없습니다.";
  return [used, limit, "이 숫자를 그대로 답하세요. 대시보드의 7일·아카데미 전체 수치를 오늘 사용량으로 말하지 마세요."].join(" ");
};

/** 묻는 말이면 서비스로 읽어 사실 한 덩어리. 묻지 않았거나 읽지 못하면 "". */
export const loadMyAiUsageNote = async (ctx, message) => {
  if (!asksMyAiUsage(message) || !ctx?.academyId || !ctx?.user?._id) return "";
  try {
    const read =
      ctx.deps?.loadMyAiUsage ||
      (async () => (await import("../../../services/aiUsageQuota.js")).getMyAiUsage(ctx.academyId, ctx.user, ctx.academy));
    return myAiUsageNote(await read());
  } catch {
    return "오늘 내 Alt 사용량을 읽지 못했습니다. 7일 수치를 오늘 사용량으로 말하지 말고, 읽지 못했다고 먼저 밝히세요.";
  }
};
