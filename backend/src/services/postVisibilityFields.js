/**
 * services/boards.js의 canUserSeePost(글 열람 판정)가 읽는 글 필드. canUserSeePost와 짝을 이룬다.
 * 글을 select로 골라 불러온 뒤 canUserSeePost에 넘기는 곳은 이 필드를 꼭 함께 고른다.
 * 필드를 손으로 적은 곳(Alter 보드 글 도구)이 targetAudience를 빠뜨려 「대상 없음 = 전체 공개」로 판정되어,
 * 교사용·관리자용 옛 글을 학생·교사에게 보여 줬다(계약 시험 posts.contract.test.js가 찾음).
 * canUserSeePost가 새 필드를 읽게 되면 여기에 더한다(tests/services/postVisibilityFields.test.js가 확인).
 */
export const POST_VISIBILITY_FIELDS = Object.freeze([
  "author",
  "authorId",
  "board",
  "isDraft",
  "permissionRead",
  "targetAudience",
]);

/** select 문자열에 글 열람 판정 필드를 더한다. 예: withPostVisibilityFields("title content") */
export const withPostVisibilityFields = (fields = "") =>
  [...new Set([...String(fields).split(/\s+/).filter(Boolean), ...POST_VISIBILITY_FIELDS])].join(" ");
