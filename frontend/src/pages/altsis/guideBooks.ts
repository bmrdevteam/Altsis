/** 내려받는 책자(public/guide-books). 첫 페이지와 안내 문서의 링크가 함께 쓴다 */

/** 주소의 이름 → 받은 파일의 이름 */
export const GUIDE_BOOKS: Record<string, string> = {
  "guide-1": "Altsis 안내서 1 학교생활",
  "guide-2": "Altsis 안내서 2 학교 만들기",
  "guide-1-en": "The Altsis Guide 1 School Life",
  "guide-2-en": "The Altsis Guide 2 Building a School",
  teacher: "Altsis 소책자 교사용",
  "teacher-a4": "Altsis 소책자 교사용 (A4 인쇄)",
  student: "Altsis 소책자 학생용",
  "student-a4": "Altsis 소책자 학생용 (A4 인쇄)",
  parent: "Altsis 소책자 학부모용",
  "parent-a4": "Altsis 소책자 학부모용 (A4 인쇄)",
  admin: "Altsis 소책자 관리자용",
  "admin-a4": "Altsis 소책자 관리자용 (A4 인쇄)",
  "teacher-admin": "Altsis 소책자 교사와 관리자용",
  "teacher-admin-a4": "Altsis 소책자 교사와 관리자용 (A4 인쇄)",
  "leaflet-a4": "Altsis 소개 리플릿 (A4 인쇄)",
};

/** 책자의 주소면 받을 파일 이름, 아니면 빈 글 */
export const guideBookName = (href: string): string => {
  const id = /^\/guide-books\/([\w-]+)\.pdf$/.exec(href)?.[1] ?? "";
  return Object.hasOwn(GUIDE_BOOKS, id) ? `${GUIDE_BOOKS[id]}.pdf` : "";
};

/** 책자의 주소면 내려받는다. @returns 책자였는가 */
export const downloadGuideBook = (href: string): boolean => {
  const name = guideBookName(href);
  if (!name) return false;
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  return true;
};
