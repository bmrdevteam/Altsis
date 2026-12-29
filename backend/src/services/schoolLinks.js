/**
 * 학교 링크 저장 규칙(#2564). 화면 frontend utils/schoolLinks.ts와 같은 규칙.
 * 주소에 https 같은 앞머리가 없으면 붙인다: www.naver.com이 Altsis 안쪽 주소로 열렸다.
 */
export const linkHref = (url) => {
  const u = String(url ?? "").trim();
  if (!u || /^[a-z][a-z0-9+.-]*:/i.test(u) || u.startsWith("/")) return u;
  return `https://${u}`;
};

/** @param {Array<{title: string, url: string}>} links */
export const normalizeSchoolLinks = (links) =>
  (Array.isArray(links) ? links : []).map((l) => ({ title: String(l?.title ?? "").trim(), url: linkHref(l?.url) }));
