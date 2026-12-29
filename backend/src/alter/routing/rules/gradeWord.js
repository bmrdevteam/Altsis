/**
 * 「2학년」처럼 학년을 가리키는 낱말인가. 학년은 학교 자료라 제품 안내에 나오지 않아도 묻는 기능이 아니다
 * (tools/lib/schoolVocabulary.js가 안내 검색의 주제에서 뺀다).
 */
export const isGradeWord = (word) => /^\d{1,2}학년$/.test(String(word || ""));
