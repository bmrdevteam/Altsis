/**
 * 사전 등록 예약에서 한 칸의 고를 수 있는 값(#2624).
 * 다른 예약 칸에서 이미 고른 값과 맞는 조합 가운데 남은 자리가 있는 것만 본다.
 * 예전에는 다른 칸을 보지 않아, 마감된 시간이나 만들지 않은 날짜에서도 교시를 고를 수 있었다.
 */
import type { TAltFormField } from "types/altForm";

type TCombo = { values: Record<string, unknown>; availableCount: number };

const blank = (v: unknown) => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
const matches = (picked: unknown, comboValue: unknown) =>
  Array.isArray(picked) ? picked.map(String).includes(String(comboValue)) : String(picked) === String(comboValue);

export const preRegOptionsFor = (fieldId: string, combos: TCombo[], answers: Record<string, unknown>): string[] => {
  const open = combos.filter((combo) => combo.availableCount > 0 && combo.values[fieldId] !== undefined);
  const values = Array.from(new Set(open.map((combo) => String(combo.values[fieldId]))));
  const fits = (combo: TCombo, value: string, fixed: Record<string, unknown>) =>
    String(combo.values[fieldId]) === value &&
    Object.entries(combo.values).every(([other, v]) =>
      other === fieldId || (other in fixed ? String(fixed[other]) === String(v) : blank(answers[other]) || matches(answers[other], v))
    );
  // 여러 값을 고른 칸(복수 날짜)은 고른 값마다 자리가 있어야 한다: 하나만 맞아도 보여 주어 31일 없는 자리를 골랐다(#2662).
  const multi = Object.entries(answers).filter(([id, v]) => id !== fieldId && Array.isArray(v) && v.length > 1 && open.some((combo) => combo.values[id] !== undefined));
  return values.filter((value) =>
    multi.length
      ? multi.every(([id, picked]) => (picked as unknown[]).every((one) => open.some((combo) => fits(combo, value, { [id]: one }))))
      : open.some((combo) => fits(combo, value, {}))
  );
};

/**
 * 내가 이미 잡은 자리도 고를 수 있는 값에 넣는다(#2684: 남은 자리만 보여 「내 응답」·「수정」에서 고른 교시가 비었다).
 * 내 응답의 예약 칸 값을 자리 하나로 더한다.
 */
export const withMySlot = (combos: TCombo[], dupFieldIds: string[], mine?: Record<string, unknown> | null): TCombo[] => {
  if (!mine || dupFieldIds.some((id) => blank(mine[id]) || Array.isArray(mine[id]))) return combos;
  return [...combos, { values: Object.fromEntries(dupFieldIds.map((id) => [id, mine[id]])), availableCount: 1 }];
};

/** 아무도 예약하지 않은 「사전 등록」 자리인지. 응답이 아니라 빈 자리로 보인다(#2624). */
export const isOpenSlot = (form: { fields: TAltFormField[] } | null | undefined, row: { _respondent?: unknown }): boolean =>
  !row._respondent && !!form?.fields.some((f) => f.duplicateCheck?.enabled && f.duplicateCheck.mode === "preRegistration");
