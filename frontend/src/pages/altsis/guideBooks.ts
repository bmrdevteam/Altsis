/** 안내서와 소책자(public/guide-books). 첫 페이지와 안내 문서의 링크를 누르면 그 자리에서 펼쳐 본다(BookReader) */

/** 펼친 책자를 적어 두는 주소의 값(?book=teacher). 뒤로 가기로 닫힌다 */
export const BOOK_QUERY = "book";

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

export const guideBookFile = (id: string) => `/guide-books/${id}.pdf`;

/** 책자의 주소면 그 이름, 아니면 빈 글 */
export const guideBookOf = (href: string): string => {
  const id = /^\/guide-books\/([\w-]+)\.pdf$/.exec(href)?.[1] ?? "";
  return Object.hasOwn(GUIDE_BOOKS, id) ? id : "";
};

/** 지금 화면 위에 책자를 펼치는 주소(id가 없으면 닫은 주소) */
export const bookSearch = (search: string, id = ""): string => {
  const query = new URLSearchParams(search);
  if (id) query.set(BOOK_QUERY, id);
  else query.delete(BOOK_QUERY);
  const text = query.toString();
  return text && `?${text}`;
};

/** 책자 파일을 내려받는다 */
export const downloadGuideBook = (id: string) => {
  const anchor = document.createElement("a");
  anchor.href = guideBookFile(id);
  anchor.download = `${GUIDE_BOOKS[id]}.pdf`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
};
