/**
 * 응답 하나를 가리키는 짧은 번호(r + 응답 id 끝 여섯 자). 한 사람이 여러 번 제출한 활동은 이름만으로
 * 응답을 고를 수 없어, 「답이 7인 응답만」을 부탁해도 그 사람의 응답이 다 골라졌다(#2753).
 * 응답을 읽어 주는 도구가 이 번호를 싣고, 채점(grade_responses response)·결재(decide_approvals people)가 같은 번호로 고른다.
 */
const idOf = (value) => String(value?._id ?? value ?? "");

export const responseRef = (rowOrId) => `r${idOf(rowOrId).slice(-6)}`;
/** 글이 응답 번호(또는 응답 id 그대로)인가. */
export const isResponseRef = (text) => /^r[0-9a-f]{6}$/i.test(String(text || "").trim()) || /^[0-9a-f]{24}$/i.test(String(text || "").trim());
/** 번호·id가 그 응답을 가리키는가. */
export const refersTo = (text, rowOrId) => [responseRef(rowOrId), idOf(rowOrId)].includes(String(text || "").trim());
/** 이 응답 목록에서 이름이 두 번 이상 나오는 사람(번호를 붙여 보여야 하는 사람). */
export const repeatedNames = (rows, nameOf = (row) => row?._respondentName) => {
  const seen = new Map();
  for (const row of rows || []) seen.set(nameOf(row), (seen.get(nameOf(row)) || 0) + 1);
  return new Set([...seen].filter(([name, n]) => name && n > 1).map(([name]) => name));
};
