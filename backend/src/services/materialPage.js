/**
 * 자료 목록(#2386)의 쪽 나누기. 여러 출처(채팅 파일·글 첨부·내 응답·Alter 결과물)가 날짜 내림차순으로
 * 따로 읽어 온 것을 한 쪽으로 합친다. DB를 모르는 순수 함수만 둔다.
 *
 * 출처는 「원본 limit개까지 읽고, 더 있으면 frontier(읽은 것 중 가장 오래된 날짜)」를 알려 준다.
 * 권한·검색으로 걸러 낸 뒤에는 한 출처의 결과가 limit보다 훨씬 적을 수 있다. 그때 다른 출처의 더 오래된
 * 자료를 먼저 내보내면 다음 쪽(before = 마지막 날짜)에서 앞 출처의 아직 읽지 않은 자료를 건너뛴다.
 * 그래서 더 남은 출처들의 frontier 가운데 가장 최근 날짜(bound)보다 오래된 자료는 이번 쪽에 싣지 않는다.
 */

/** 쪽 크기: 기본 30, 1~100. */
export const pageLimit = (raw) => Math.min(Math.max(parseInt(raw, 10) || 30, 1), 100);

const time = (date) => new Date(date).getTime();

/** 날짜 내림차순, 같으면 id 순(쪽마다 순서가 같도록). */
const byNewest = (a, b) => time(b.date) - time(a.date) || String(a.id).localeCompare(String(b.id));

/**
 * 출처 하나가 읽은 원본에서 이번에 쓸 것과 frontier를 고른다.
 * @template T
 * @param {T[]} docs 날짜 내림차순으로 limit + 1개까지 읽은 원본
 * @param {number} limit
 * @param {(doc: T) => Date} dateOf
 * @returns {{ docs: T[], frontier: Date|null }} frontier가 null이면 이 출처는 끝까지 읽었다
 */
export const takeSourcePage = (docs, limit, dateOf) => {
  if (docs.length <= limit) return { docs, frontier: null };
  const page = docs.slice(0, limit);
  return { docs: page, frontier: dateOf(page[page.length - 1]) };
};

/**
 * 출처별 결과를 한 쪽으로 합친다.
 * @param {{ items: Object[], frontier: Date|null }[]} results
 * @param {number} limit
 * @returns {{ items: Object[], nextBefore: string|null }} nextBefore가 null이면 마지막 쪽
 */
export const mergeMaterialPage = (results, limit) => {
  const frontiers = results.map((result) => result.frontier).filter(Boolean).map(time);
  const bound = frontiers.length ? Math.max(...frontiers) : null;
  const sorted = results.flatMap((result) => result.items).sort(byNewest);
  const safe = bound === null ? sorted : sorted.filter((item) => time(item.date) >= bound);

  if (safe.length > limit) {
    // 같은 날짜(한 글의 첨부 여러 개)는 쪽 경계에서 갈라놓지 않는다. 다음 쪽은 그 날짜보다 오래된 것부터 읽는다.
    const cutTime = time(safe[limit - 1].date);
    let end = limit;
    while (end < safe.length && time(safe[end].date) === cutTime) end += 1;
    const items = safe.slice(0, end);
    const more = end < safe.length || bound !== null;
    return { items, nextBefore: more ? new Date(cutTime).toISOString() : null };
  }
  return { items: safe, nextBefore: bound === null ? null : new Date(bound).toISOString() };
};
