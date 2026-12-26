/** 제목에서 파일 이름에 못 쓰는 글자를 빼고 확장자를 붙인다 */
export const fileNameOf = (title: string, fallback: string, extension: string): string => {
  const safe = title
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return `${safe || fallback}.${extension}`;
};
