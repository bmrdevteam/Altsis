/**
 * Alter가 일하는 곳. 보통은 학기 하나이고, 학기에 등록되지 않은 사람에게는 학교 하나다(학기 없이 일정·보드만 쓰는 학교).
 *
 * 요청·확인 카드·첨부 경로는 이 곳을 글자 하나로 나른다: 학기 id 24자리, 또는 「school-」와 학교 id.
 * 학기를 받는 옛 자리에 학교가 들어가도 학기 id 모양이 아니라 조회에서 걸린다.
 * 도구 문맥(ctx)에서는 둘을 나눈다: 학교에서 일하면 seasonId는 비고 place에 이 글자가 있다. 학기가 필요한 도구가
 * 학교 id를 학기로 알고 조회하지 않게 하고, 카드를 만들 때만 placeRef로 되돌린다.
 */
const PLACE_RE = /^school-([a-f0-9]{24})$/i;

export const schoolPlace = (schoolId) => `school-${String(schoolId)}`;

/** 학교를 가리키는 글자면 그 학교 id, 아니면 "". */
export const schoolOfPlace = (ref) => (typeof ref === "string" && PLACE_RE.exec(ref)?.[1]) || "";

export const isSchoolPlace = (ref) => schoolOfPlace(ref) !== "";

/** 받은 글자를 도구 문맥의 두 칸으로 나눈다. */
export const placeFields = (ref) => (isSchoolPlace(ref) ? { seasonId: "", place: ref } : { seasonId: ref || "" });

/** 도구 문맥에서 다시 나를 글자. */
export const placeRef = (ctx) => ctx?.place || ctx?.seasonId || "";
