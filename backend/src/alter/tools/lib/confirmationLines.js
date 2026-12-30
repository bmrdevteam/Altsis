/**
 * 확인 요청 기록을 감사 로그 도구 결과에 붙인다(#1098 뮤즈 12/15: 「확인 요청 기록·상태별 건수·대기 중 몇 건」에
 * 감사 로그의 제안 건수만 답했고, 대기 카드가 있는데 0건이라고 했다). 감사 로그는 카드 상태를 모른다.
 */

import { wallStamp } from "./wallTime.js";

export const CONFIRMATION_STATES = { pending: "대기 중", consumed: "승인", cancelled: "취소", revised: "고친 카드로 바뀜", expired: "기한 지남" };

/** 저장된 시각 → 학교 시각 「12-15 09:30」. 틀린 값이면 "". */
export const shortStamp = (value, at) => (wallStamp(value, false, at) || "").slice(5);

export const confirmationLine = (row, at) =>
  [shortStamp(row.createdAt, at), row.userName || "이름 없음", row.skillId, row.stage, CONFIRMATION_STATES[row.state] || row.state]
    .filter(Boolean)
    .join(" · ");

/** 도구 결과에 넣을 confirmations 묶음과 요약 한 줄. */
export const confirmationSummary = (view, rangeLabel, at) => {
  const all = view?.all || view?.records || [];
  const counts = {};
  for (const row of all) {
    const label = CONFIRMATION_STATES[row.state] || row.state;
    counts[label] = (counts[label] || 0) + 1;
  }
  const pending = view?.pending || [];
  // 지금 열린 카드는 날짜와 상관없이 센 수다. 목록(최대 40건)의 길이를 수로 쓰면 「대기 40건」과 「대기 11건」이 어긋났다(#1924).
  const pendingNow = Number.isFinite(view?.pendingTotal) ? view.pendingTotal : pending.length;
  const countText = Object.entries(counts).map(([label, n]) => `${label} ${n}`).join(", ");
  return {
    confirmations: {
      range: rangeLabel,
      total: all.length,
      counts,
      rows: (view?.records || []).map((row) => confirmationLine(row, at)),
      pendingNow,
      pendingRows: pending.slice(0, 10).map((row) => confirmationLine(row, at)),
    },
    line: `확인 요청(확인 카드) ${rangeLabel}: ${all.length}건${countText ? `(${countText})` : ""}. 날짜와 상관없이 지금 대기 중인 확인 요청 ${pendingNow}건.`,
  };
};
