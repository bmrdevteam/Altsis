/**
 * 학교 기본 정보(학교 설정의 이름·학교 ID)를 턴 앞 사실로 둔다.
 *
 * #913: 「설정 > 등록된 학교」 화면에 학교 ID(dayeval)가 보이는데 학교 기본 정보를 물으니 학교 ID를 「정보 없음」으로 답했다.
 * 이름·ID는 어느 도구도 돌려주지 않는 학교 설정 값이라, 이미 들고 있는 값을 묻는 말에만 코드가 건넨다.
 * 주소·연락처는 Altsis 학교 설정에 없는 값이라 없다고 적는다.
 */

const ASKS_SCHOOL_INFO = /학교\s*(?:의\s*)?(?:ID|아이디|코드|기본\s*정보|정보|주소|연락처|전화|이름)/i;

/** 학교 기본 정보를 묻는 말인가. */
export const asksSchoolInfo = (message = "") => ASKS_SCHOOL_INFO.test(String(message || ""));

/** 학교 정보를 물으면 이 학교의 이름·학교 ID 한 줄. 묻지 않았거나 학교를 모르면 "". */
export const schoolInfoNote = (message, school) => {
  if (!asksSchoolInfo(message)) return "";
  const name = String(school?.schoolName || "").trim();
  const id = String(school?.schoolId || "").trim();
  if (!name && !id) return "";
  return [
    `이 학교의 학교 설정 값: 학교 이름 「${name || "비어 있음"}」, 학교 ID 「${id || "비어 있음"}」.`,
    "이 값은 그대로 답하세요. 주소·연락처는 Altsis 학교 설정에 없는 값이니 정보 없음으로 답합니다.",
  ].join(" ");
};
