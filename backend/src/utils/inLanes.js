/**
 * 여럿을 정한 수만큼씩 함께 한다. 하나라도 실패하면 새로 시작하지 않고, 하던 것이 끝난 뒤 첫 오류를 던진다.
 * @template T
 * @param {T[]} rows
 * @param {number} lanes 함께 도는 수
 * @param {(row: T) => Promise<unknown>} work
 */
export const inLanes = async (rows, lanes, work) => {
  const waiting = rows.values();
  const errors = [];
  const lane = async () => {
    for (const row of waiting) {
      if (errors.length) return;
      try {
        await work(row);
      } catch (err) {
        errors.push(err);
      }
    }
  };
  await Promise.all(Array.from({ length: lanes }, lane));
  if (errors.length) throw errors[0];
};
