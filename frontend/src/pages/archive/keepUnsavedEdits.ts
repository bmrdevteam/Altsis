import _ from "lodash";

/**
 * 기록을 다시 읽을 때 저장하지 않은 학생별 고침을 남긴다(#2547).
 * 고른 학생을 바꾸거나 같은 기록 메뉴를 다시 누르면 화면이 모두 다시 읽으며 고치던 글을 새로 읽은 값으로 덮었다.
 * 다시 읽은 학생 가운데 고친 것(지금 값이 처음 값과 다른 것)은 지금 값과 그 처음 값을 그대로 두고, 나머지는 새로 읽은 값을 쓴다.
 * 종합의견처럼 학생마다 한 줄이든 봉사활동실적처럼 여러 줄이든 같은 열쇠(학생 등록)로 묶어 본다.
 */
export const keepUnsavedEdits = <T,>(
  loaded: T[],
  current: T[],
  initial: T[],
  keyOf: (row: T) => string
): { rows: T[]; initial: T[] } => {
  const by = (rows: T[]) => _.groupBy(rows, keyOf);
  const [loadedBy, currentBy, initialBy] = [by(loaded), by(current), by(initial)];
  const keys = _.uniq(loaded.map(keyOf));
  const rows: T[] = [];
  const nextInitial: T[] = [];
  for (const key of keys) {
    const edited = currentBy[key] && !_.isEqual(currentBy[key], initialBy[key] ?? []);
    rows.push(...(edited ? currentBy[key] : loadedBy[key]));
    nextInitial.push(...(edited ? initialBy[key] ?? [] : _.cloneDeep(loadedBy[key])));
  }
  return { rows, initial: nextInitial };
};
