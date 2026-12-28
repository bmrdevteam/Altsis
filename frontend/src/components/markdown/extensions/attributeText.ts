/** HTML 속성에 넣을 글. 마크다운과 우리 전처리(표·멘션·수식·코드)가 뜻을 두는 글자도 엔티티로 바꿔, 저장한 글이 도중에 갈라지지 않게 한다. */
export const attributeText = (value: string): string =>
  value
    .replace(/\s+/g, " ")
    .trim()
    .replace(/&/g, "&amp;")
    .replace(/[<>"'|@$`[\]\\*_~]/g, (letter) => `&#${letter.charCodeAt(0)};`);
