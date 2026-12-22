/**
 * 확인 요청 기록을 감사 로그 도구 결과에 붙인다(#1098 뮤즈 12/15: 「확인 요청 기록·상태별 건수·대기 중 몇 건」에
 * 감사 로그의 제안 건수만 답했고, 대기 카드가 있는데 0건이라고 했다). 감사 로그는 카드 상태를 모른다.
 */

export const CONFIRMATION_STATES = { pending: "대기 중", consumed: "승인", cancelled: "취소", expired: "기한 지남" };
const KST_MS = 9 * 60 * 60 * 1000;

const kstTime = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Date(date.getTime() + KST_MS).toISOString().slice(5, 16).replace("T", " ");
};

export const confirmationLine = (row) =>
  [kstTime(row.createdAt), row.userName || "이름 없음", row.skillId, row.stage, CONFIRMATION_STATES[row.state] || row.state]
    .filter(Boolean)
    .join(" · ");

/** 도구 결과에 넣을 confirmations 묶음과 요약 한 줄. */
export const confirmationSummary = (view, rangeLabel) => {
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
      rows: (view?.records || []).map(confirmationLine),
      pendingNow,
      pendingRows: pending.slice(0, 10).map(confirmationLine),
    },
    line: `확인 요청(확인 카드) ${rangeLabel}: ${all.length}건${countText ? `(${countText})` : ""}. 날짜와 상관없이 지금 대기 중인 확인 요청 ${pendingNow}건.`,
  };
};
