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

const DAYS = "일월화수목금토";
/** 날짜 하나는 요일을 잘못 적은 것일 수 있다. 서로 다른 날짜가 이만큼 한 해와 맞으면 그 해다. */
const LEAST_DAYS = 2;
/**
 * 글에 해 없이 적힌 요일들이 함께 가리키는 다가올 해. 12월 말에 쓴 여름 계획의 「7/5(월)·7/7(수)」를 가까운 해(지난 7월)로 보아
 * 맞는 요일을 「(일)·(화)」로 바꾸고 「7/2」에는 지난해 요일을 붙였다(2026-12-31 drB1 ch-p-drop-day).
 * 가까운 해가 이미 지났고, 요일을 적은 날짜가 모두 다가올 해와 맞을 때만 본다. 아니면 0.
 */
const comingByDays = (text, { month, day }, today, forms) => {
  const [near] = nearDates({ month, day }, today);
  if (near == null || near >= today) return 0;
  const year = new Date(near).getUTCFullYear() + 1;
  if (!(validDate(year, month, day) > today)) return 0;
  const rows = forms.flatMap(({ re, parts }) => [...String(text || "").matchAll(re)].map((m) => ({ ...parts(m), weekday: m[6] })).filter((p) => !p.year));
  const right = rows.every((p) => DAYS[new Date(validDate(year, p.month, p.day) ?? NaN).getUTCDay()] === p.weekday);
  return right && new Set(rows.map((p) => `${p.month}/${p.day}`)).size >= LEAST_DAYS ? year : 0;
};

/**
 * 사용자가 해 없이 요일과 함께 준 날짜의 해. 12월에 말한 「10월 15일 금요일」 축제는 다음 해인데 가까운 해(지난 10월)로 보아
 * 맞는 요일을 「목요일」로 바꿨다(2026-12-27 스킬 측정 sk-site-festival 두 번). 말한 적이 없으면 글(text)의 요일들로 보고, 그것도 없으면 0.
 */
export const yearByWeekday = (said, { month, day }, today, { forms, resolve, text = "" }) => {
  for (const { re, parts } of forms) {
    for (const m of String(said || "").matchAll(re)) {
      const p = parts(m);
      if (!p.year && p.month === month && p.day === day) return new Date(resolve({ ...p, weekday: m[6] }, today) ?? today).getUTCFullYear();
    }
  }
  return comingByDays(text, { month, day }, today, forms);
};
