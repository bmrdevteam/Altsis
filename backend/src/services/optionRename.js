/**
 * 보기 글을 고치면 이미 낸 응답의 그 답도 새 글로 바꾼다(#2648).
 * 응답은 고른 보기를 글자 그대로 저장한다. 「서울특별시」를 「서울시」로 고치면 정답은 새 글을 따라가는데(화면 quizAnswerKey.ts)
 * 낸 응답은 옛 글로 남아, 다시 채점하면 틀림이 되고 응답 화면에서 고른 보기가 비어 보였다.
 * 같은 자리의 보기 글만 바뀐 것(개수가 같고, 옛 글이 새 목록에 없고 새 글이 옛 목록에 없음)을 고침으로 본다.
 * 보기를 더하거나 지운 것, 자리를 바꾼 것은 고침이 아니다.
 */

/** 양식 수정 전 보기 목록. */
export const optionSnapshot = (form) =>
  new Map((form.fields || []).filter((f) => Array.isArray(f.options)).map((f) => [String(f._id), [...f.options]]));

/** 칸마다 { 옛 글: 새 글 }. 바뀐 칸이 없으면 빈 Map. */
export const optionRenames = (before, form) => {
  const renames = new Map();
  for (const field of form.fields || []) {
    const old = before.get(String(field._id));
    const now = Array.isArray(field.options) ? field.options : null;
    if (!old || !now || old.length !== now.length) continue;
    const pairs = old.map((text, i) => [text, now[i]]).filter(([a, b]) => a !== b && !now.includes(a) && !old.includes(b));
    if (pairs.length) renames.set(String(field._id), new Map(pairs));
  }
  return renames;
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
