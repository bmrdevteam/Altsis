/**
 * 보기 글을 고치면 이미 낸 응답의 그 답도 새 글로 바꾼다(#2648).
 * 응답은 고른 보기를 글자 그대로 저장한다. 「서울특별시」를 「서울시」로 고치면 정답은 새 글을 따라가는데(화면 quizAnswerKey.ts)
 * 낸 응답은 옛 글로 남아, 다시 채점하면 틀림이 되고 응답 화면에서 고른 보기가 비어 보였다.
 * 어느 보기를 고쳤는지는 보기 번호로 안다(optionIds.js, #2676). 번호를 보내지 않은 저장(옛 화면, Alter 도구)만
 * 두 목록에 다 있는 보기 사이의 같은 틈에서 옛 글이 사라지고 새 글이 생긴 것을 고침으로 본다(renamePairs).
 */

/**
 * 한 칸의 고친 보기 짝. 두 목록에 다 있는 보기(같은 순서)를 기준점으로 삼아 그 사이 틈마다 짝을 짓는다.
 * 틈의 옛 보기 수가 새 보기 수 이하면 앞에서부터 짝(같은 저장에서 보기를 더한 경우, #2676), 많으면(지움) 짓지 않는다.
 * 남은 보기의 순서가 바뀌었으면 고침으로 보지 않는다.
 */
export const renamePairs = (old, now) => {
  const common = old.filter((text) => now.includes(text));
  if (common.join("\u0000") !== now.filter((text) => old.includes(text)).join("\u0000")) return [];
  const gaps = (list) => {
    const out = [[]];
    for (const text of list) (common.includes(text) ? out.push([]) : out[out.length - 1].push(text));
    return out;
  };
  const before = gaps(old);
  const after = gaps(now);
  return before.flatMap((gap, i) => (gap.length <= after[i].length ? gap.map((text, j) => [text, after[i][j]]) : []));
};

const renamed = (value, map) => (Array.isArray(value) ? value.map((v) => (map.has(v) ? map.get(v) : v)) : map.has(value) ? map.get(value) : value);

/** 낸 응답·임시 저장의 옛 보기 글을 새 글로 바꾼다. 바꾼 응답 수. */
export const renameAnswers = async (Rows, form, renames) => {
  if (!renames.size) return 0;
  const or = [...renames].map(([id, map]) => ({ [`data.${id}`]: { $in: [...map.keys()] } }));
  const rows = await Rows.find({ form: form._id, $or: or }).select("data").lean();
  const ops = [];
  for (const row of rows) {
    const data = row.data instanceof Map ? Object.fromEntries(row.data) : row.data || {};
    const set = {};
    for (const [id, map] of renames) if (id in data && JSON.stringify(renamed(data[id], map)) !== JSON.stringify(data[id])) set[`data.${id}`] = renamed(data[id], map);
    if (Object.keys(set).length) ops.push({ updateOne: { filter: { _id: row._id }, update: { $set: set } } });
  }
  if (ops.length) await Rows.bulkWrite(ops);
  return ops.length;
};
