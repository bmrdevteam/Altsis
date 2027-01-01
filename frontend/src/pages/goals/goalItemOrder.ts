/**
 * 학교 goalDisplay.itemOrder — ON 항목 표시 순서
 */

/** 항목이 속한 묶음(수강 현황·기록·보드 …). id는 「묶음:이름」이다(goalItemCatalog) */
const groupOf = (id?: string) => id?.split(":")[0];

/**
 * 저장된 순서에 없는 활성 항목을 더해 최종 순서를 만든다. 저장된 것끼리의 순서는 지킨다.
 * 새 항목은 맨 뒤가 아니라 같은 묶음에서 바로 앞 항목(enabledIds의 차례) 뒤에 두어, 목표 화면처럼 묶음끼리 모이게 한다.
 * 서버의 services/goalDisplayCatalog.js syncItemOrder와 같아야 한다.
 */
export function syncItemOrder(
  stored: string[] | undefined | null,
  enabledIds: string[]
): string[] {
  const enabledSet = new Set(enabledIds);
  const kept: string[] = [];
  const seen = new Set<string>();
  for (const id of stored || []) {
    if (!enabledSet.has(id) || seen.has(id)) continue;
    seen.add(id);
    kept.push(id);
  }
  enabledIds.forEach((id, index) => {
    if (seen.has(id)) return;
    seen.add(id);
    const before = enabledIds[index - 1];
    const next = kept.findIndex((one) => groupOf(one) === groupOf(id));
    const at = groupOf(before) === groupOf(id) ? kept.indexOf(before) + 1 : next;
    kept.splice(at < 0 ? kept.length : at, 0, id);
  });
  return kept;
}

/** itemOrder 기준으로 정렬. 순서에 없는 항목은 같은 묶음 곁에(syncItemOrder), id가 없는 항목은 맨 뒤에 둔다. */
export function sortByItemOrder<T extends { id?: string }>(
  items: T[],
  order?: string[] | null
): T[] {
  if (!order || order.length === 0) return items;
  const ids = items.flatMap(({ id }) => (id ? [id] : []));
  const rank = new Map(syncItemOrder(order, ids).map((id, i) => [id, i]));
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const aId = a.item.id;
      const bId = b.item.id;
      const ar = aId && rank.has(aId) ? (rank.get(aId) as number) : Number.POSITIVE_INFINITY;
      const br = bId && rank.has(bId) ? (rank.get(bId) as number) : Number.POSITIVE_INFINITY;
      if (ar !== br) return ar - br;
      return a.index - b.index;
    })
    .map(({ item }) => item);
}

export function reorderIds(
  ids: string[],
  fromIndex: number,
  insertAt: number
): string[] {
  if (fromIndex < 0 || fromIndex >= ids.length) return ids;
  let to = Math.max(0, Math.min(insertAt, ids.length));
  if (fromIndex === to || fromIndex === to - 1) return ids;
  const next = [...ids];
  const [item] = next.splice(fromIndex, 1);
  if (fromIndex < to) to -= 1;
  next.splice(to, 0, item);
  return next;
}
