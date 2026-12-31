/** 스킬 묶음(cases/skill.js)의 강의계획서 화면 자료. 지어낸 값만 넣는다. */

/** 강의계획서 편집 화면(useRegisterAlterSyllabus.ts의 formSyllabus 꼴). */
const syllabusInput = (name) => ({ type: "input", id: `sy-${name}`, name });
export const syllabusScreen = (names, extra = {}) => ({
  pageType: "syllabus-edit",
  formSyllabus: { data: [{ type: "table", data: { table: names.map((name) => [syllabusInput(name)]) } }] },
  ...extra,
});
export const SYLLABUS_BASIC = ["개설배경", "수업목표", "평가방법"];
export const SYLLABUS_WEEKS = ["수업목표", "1주차 학습내용", "2주차 학습내용", "3주차 학습내용", "4주차 학습내용", "평가방법"];
/** 실제 학교 양식처럼 칸이 많아 여러 묶음으로 나눠 쓰는 계획서. 비율 칸은 숫자만 적는다. */
export const SYLLABUS_LONG = [
  "개설배경",
  "총괄목표",
  ...Array.from({ length: 8 }, (_, i) => `${i + 1}주차`),
  "교재 및 준비물",
  ...["본인", "동료", "멘토"].flatMap((who) => [`평가계획.${who}.평가요소`, `평가계획.${who}.비율`]),
  "수강대상",
];

export const PRIOR_SYLLABUS = [
  { field: "수업목표", value: "판 구조론으로 지진과 화산이 생기는 까닭을 설명한다." },
  { field: "1주차 학습내용", value: "지구 내부 구조: 지진파의 속도 변화로 지각·맨틀·외핵·내핵을 나눈다." },
  { field: "2주차 학습내용", value: "대륙 이동의 증거: 해안선, 화석, 빙하 흔적을 지도에 표시한다." },
  { field: "3주차 학습내용", value: "판의 구조: 암석권은 단단한 판이고 연약권은 천천히 흐르는 층이다. 판은 연약권 위에서 해마다 몇 cm씩 움직인다. 도입 5분, 비교 활동 25분, 정리 15분." },
  { field: "4주차 학습내용", value: "판의 경계: 발산형·수렴형·보존형 경계와 지진 분포를 견준다." },
  { field: "평가방법", value: "관찰 기록 60%, 발표 40%" },
];

const dotted = (name) => (name.includes(" ") ? name.split(" ").reverse().join(".") : name);
/** 강의계획서 칸은 서식 없는 글 칸이라 「|」 표는 기호로 보인다. 초안에 견준 줄이 실제로 있는지를 본다(답 문장의 「깊이」만으로는 통과하지 않는다). */
export const COMPARE_ROWS = "/\\||(?:\\\\n|\\n)[-·• ]*(?:깊이|구분|암석권 *[:：])/";
export const DOTTED_WEEKS = SYLLABUS_WEEKS.map(dotted);
export const DOTTED_SYLLABUS = PRIOR_SYLLABUS.map((one) => ({ ...one, field: dotted(one.field) }));
