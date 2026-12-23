/**
 * 학교 링크(관리 > 학교 > 링크, 왼쪽 메뉴 「링크」) 규칙 한 곳(#2564).
 * - 주소에 https 같은 앞머리가 없으면 붙인다(www.naver.com이 Altsis 안쪽 주소로 열렸다).
 * - 제목·주소가 다 찬 줄만 저장한다. 빈 줄 하나 때문에 다른 줄까지 저장되지 않던 것을 막는다.
 * - 표의 줄 번호 같은 덧붙은 값은 빼고 견준다(늘 다르다고 봐 쓰는 중에 표를 다시 채웠다).
 */
export type TSchoolLink = { title: string; url: string };

export const linkHref = (url: string) => {
  const u = String(url || "").trim();
  if (!u || /^[a-z][a-z0-9+.-]*:/i.test(u) || u.startsWith("/")) return u;
  return `https://${u}`;
};

export const linkRow = (row: any): TSchoolLink => ({ title: String(row?.title ?? ""), url: String(row?.url ?? "") });

export const savableLinks = (rows: any[]): TSchoolLink[] =>
  (rows || [])
    .map(linkRow)
    .filter((l) => l.title.trim() && l.url.trim())
    .map((l) => ({ title: l.title.trim(), url: linkHref(l.url) }));

export const sameLinks = (a: any[], b: any[]) => JSON.stringify(savableLinks(a)) === JSON.stringify(savableLinks(b));
