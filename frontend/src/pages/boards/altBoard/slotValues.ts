/** 「정한 자리」를 만들 때 쓰는 셈: 시각·숫자 범위를 값 목록으로, 값들을 자리로. */

/** 범위 하나에서 만드는 값의 상한(간격을 잘못 적어 화면이 멈추지 않게) */
const MAX_VALUES = 500;

export type TSlotField = { fieldId: string; values: string[] };
export type TSlotCombo = { values: Record<string, unknown>; total?: number; availableCount: number };

const minutesOf = (clock: string) => {
  const [hour, minute] = clock.split(":").map(Number);
  return Number.isFinite(hour) && Number.isFinite(minute) ? hour * 60 + minute : NaN;
};
const clockOf = (minutes: number) => [Math.floor(minutes / 60), minutes % 60].map((n) => String(n).padStart(2, "0")).join(":");

/** 시작부터 끝 전까지 간격마다의 시각. 15:00~16:00을 20분마다면 15:00, 15:20, 15:40 */
export const clockValues = (start: string, end: string, step: number): string[] => {
  const from = minutesOf(start);
  const until = minutesOf(end);
  const every = Math.floor(step);
  if (!(from < until) || !(every > 0)) return [];
  const values: string[] = [];
  for (let at = from; at < until && values.length < MAX_VALUES; at += every) values.push(clockOf(at));
  return values;
};

/** 최소부터 최대까지 간격마다의 수 */
export const numberValues = (min: number, max: number, step: number): string[] => {
  if (!(min <= max) || !(step > 0)) return [];
  const values: string[] = [];
  for (let i = 0; min + i * step <= max && values.length < MAX_VALUES; i += 1) values.push(String(min + i * step));
  return values;
};

/** 문항마다의 값으로 만드는 모든 자리 */
export const slotCombos = (fields: TSlotField[]): Record<string, string>[] =>
  fields.reduce<Record<string, string>[]>(
    (combos, { fieldId, values }) => combos.flatMap((combo) => values.map((value) => ({ ...combo, [fieldId]: value }))),
    fields.length ? [{}] : []
  );

const comboKey = (ids: string[], values: Record<string, unknown>) => JSON.stringify(ids.map((id) => String(values[id] ?? "")));

/**
 * 새로 만들 빈 줄. 이미 있는 자리는 모자란 만큼만 더한다
 * (예전에는 같은 자리를 두 번 만들면 정한 수의 두 배를 받았다).
 */
export const missingSlots = (fields: TSlotField[], perSlot: number, existing: TSlotCombo[]): Record<string, string>[] => {
  const ids = fields.map((field) => field.fieldId);
  const have = new Map(existing.map((slot) => [comboKey(ids, slot.values), slot.total ?? slot.availableCount]));
  const seats = Math.max(1, Math.floor(perSlot) || 1);
  return slotCombos(fields).flatMap((combo) => {
    const lack = Math.max(0, seats - (have.get(comboKey(ids, combo)) || 0));
    return Array.from({ length: lack }, () => ({ ...combo }));
  });
};

export type TSlotGroup = { key: string; label: string; slots: { key: string; label: string; total: number; left: number }[] };

/** 만들어 둔 자리를 첫 문항(보통 날짜)으로 묶어 보인다. 문항이 하나면 한 묶음이다. */
export const slotGroups = (ids: string[], combos: TSlotCombo[], labelOf: (id: string, value: string) => string): TSlotGroup[] => {
  const filled = combos.filter((combo) => ids.every((id) => (combo.values[id] ?? "") !== ""));
  const groupId = ids.length > 1 ? ids[0] : null;
  const groups = new Map<string, TSlotGroup>();
  for (const combo of filled) {
    const key = groupId ? String(combo.values[groupId]) : "";
    const group = groups.get(key) ?? { key, label: groupId ? labelOf(groupId, key) : "", slots: [] };
    const rest = groupId ? ids.slice(1) : ids;
    group.slots.push({
      key: comboKey(ids, combo.values),
      label: rest.map((id) => labelOf(id, String(combo.values[id]))).join(" · "),
      total: combo.total ?? combo.availableCount,
      left: combo.availableCount,
    });
    groups.set(key, group);
  }
  return Array.from(groups.values()).sort((a, b) => a.key.localeCompare(b.key, undefined, { numeric: true }));
};
