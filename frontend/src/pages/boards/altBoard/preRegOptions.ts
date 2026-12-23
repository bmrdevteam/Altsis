/**
 * 사전 등록 예약에서 한 칸의 고를 수 있는 값(#2624).
 * 다른 예약 칸에서 이미 고른 값과 맞는 조합 가운데 남은 자리가 있는 것만 본다.
 * 예전에는 다른 칸을 보지 않아, 마감된 시간이나 만들지 않은 날짜에서도 교시를 고를 수 있었다.
 */
type TCombo = { values: Record<string, unknown>; availableCount: number };

const blank = (v: unknown) => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
const matches = (picked: unknown, comboValue: unknown) =>
  Array.isArray(picked) ? picked.map(String).includes(String(comboValue)) : String(picked) === String(comboValue);

export const preRegOptionsFor = (fieldId: string, combos: TCombo[], answers: Record<string, unknown>): string[] => {
  const out = new Set<string>();
  for (const combo of combos) {
    if (combo.availableCount <= 0 || combo.values[fieldId] === undefined) continue;
    const fitsOthers = Object.entries(combo.values).every(([other, v]) => other === fieldId || blank(answers[other]) || matches(answers[other], v));
    if (fitsOthers) out.add(String(combo.values[fieldId]));
  }
  return Array.from(out);
};
