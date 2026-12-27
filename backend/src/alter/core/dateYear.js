/**
 * 해가 적히지 않은 날짜가 어느 해인지 정한다. 날짜 꼴(정규식)은 koDates.js에 있고, 여기는 셈만 둔다.
 * No domain imports.
 */
const validDate = (year, month, day) => {
  if (!(month >= 1 && month <= 12 && day >= 1 && day <= 31)) return null;
  const t = Date.UTC(year, month - 1, day);
  const d = new Date(t);
  return d.getUTCMonth() === month - 1 && d.getUTCDate() === day ? t : null;
};

/** 앞뒤 한 해까지의 그 날짜(UTC 0시 ms). 해가 적혔으면 그것 하나, 아니면 지금과 가까운 차례. 없는 날짜는 뺀다. */
export const nearDates = ({ year, month, day }, today) => {
  const base = new Date(today).getUTCFullYear();
  return (year ? [year] : [base - 1, base, base + 1]).map((y) => validDate(y, month, day)).filter((t) => t != null).sort((a, b) => Math.abs(a - today) - Math.abs(b - today));
};

/**
 * 사용자가 해 없이 요일과 함께 준 날짜의 해. 12월에 말한 「10월 15일 금요일」 축제는 다음 해인데 가까운 해(지난 10월)로 보아
 * 맞는 요일을 「목요일」로 바꿨다(2026-12-27 스킬 측정 sk-site-festival 두 번). 말한 적이 없으면 0.
 */
export const yearByWeekday = (said, { month, day }, today, { forms, resolve }) => {
  for (const { re, parts } of forms) {
    for (const m of String(said || "").matchAll(re)) {
      const p = parts(m);
      if (!p.year && p.month === month && p.day === day) return new Date(resolve({ ...p, weekday: m[6] }, today) ?? today).getUTCFullYear();
    }
  }
  return 0;
};
