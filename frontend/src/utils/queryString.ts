/**
 * 조회 조건을 주소 뒤의 「?열쇠=값&」으로.
 * 값이 없는(undefined) 조건은 뺀다: 그대로 붙이면 서버가 「undefined」라는 글자를 찾는다.
 */
export const queryString = (params?: object): string => {
  if (!params) return "";
  return Object.entries(params)
    .filter(([, value]) => value !== undefined)
    .reduce((query, [key, value]) => `${query}${key}=${encodeURIComponent(value)}&`, "?");
};
