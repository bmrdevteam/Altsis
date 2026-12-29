/**
 * 출력 양식 「생활기록부」(#2809): 꾸러미 「프로젝트 학교 방식 (고등)」의 기록 양식·평가 항목을 읽는 문서.
 * 이름은 모두 그 꾸러미의 것이다(`backend/seed/templates/pack-project-school-high.json`). 어긋나면 `links.js`의 검사가 알린다.
 *
 * 꾸러미에 없어 대상 학교의 설정을 따르는 이름: 학기 이름(TERMS), 교과 머리(SUBJECT_HEAD — 학기 설정의 교과목 머리).
 * 「상담 일지」는 싣지 않았다(상담 내용은 내어 주는 문서에 넣지 않는다).
 */
import { archivePath, attendanceTable, blank, createBlocks, data, head, notEmpty } from "./blocks.js";

export const PROJECT_RECORD_TITLE = "생활기록부";
/** 평가 표를 나누는 학기 이름. 대상 학교의 학기 이름이 다르면 그 표는 빈다(맞추기는 범위 밖). */
export const TERMS = Object.freeze(["1학기", "2학기"]);
/** 학기 설정의 교과목 머리 이름 */
const SUBJECT_HEAD = "교과";

const PERSON = "인적 사항";
const person = (field, extra) => data(archivePath(PERSON, field), extra);

/** @returns {{ type: "print", title: string, data: object[] }} */
export const buildProjectRecordForm = () => {
  const blocks = createBlocks("prj");
  const { paragraph, table, section, caption, recordTable, evaluationTable } = blocks;
  const grade = { head: "학년", width: 0.8, align: "center" };

  const body = [
    paragraph(PROJECT_RECORD_TITLE, { fontSize: "22px", fontWeight: 700, textAlign: "center" }),

    section("1. 인적 사항"),
    table({
      columns: [1, 2, 1, 2, 1.4],
      rows: [
        [head("성명"), person("성명"), head("성별"), person("성별"), person("사진", { rowSpan: 3, align: "center" })],
        [head("생년월일"), person("생년월일"), head("졸업대장 번호"), person("졸업대장 번호"), blank()],
        [head("주소"), person("주소", { colSpan: 3 }), blank(), blank(), blank()],
        [head("학적 사항"), person("학적 사항", { colSpan: 4 }), blank(), blank(), blank()],
        [head("특기 사항"), person("특기 사항", { colSpan: 4 }), blank(), blank(), blank()],
      ],
    }),

    section("2. 학적"),
    recordTable("학적 등록", [{ head: "학년", align: "center" }, { head: "학번", align: "center" }, { head: "담임", align: "center" }], { order: "학년" }),

    section("3. 출결"),
    attendanceTable(blocks, {
      form: "출결",
      grade: "학년",
      days: "수업일수",
      groups: ["결석", "지각", "조퇴", "결과"].map((group) => ({ head: group, fieldOf: (kind) => `${group} ${kind}` })),
      note: { head: "특기 사항", field: "특기 사항" },
      order: "학년",
    }),

    section("4. 수상 경력"),
    recordTable("수상 경력", [grade, { head: "수상명", width: 2 }, { head: "등위" }, { head: "수상 연월일", width: 1.2 }, { head: "수여 기관", width: 1.4 }, { head: "참가 대상", width: 1.4 }], { order: "학년" }),

    section("5. 자격증"),
    recordTable("자격증", [{ head: "명칭 또는 종류", width: 2 }, { head: "번호 또는 내용", width: 2 }, { head: "취득 연월일" }, { head: "발급 기관", width: 1.5 }]),

    section("6. 창의적 체험활동"),
    recordTable("창의적 체험활동", [grade, { head: "영역", width: 1.2, align: "center" }, { head: "시간", width: 0.8, align: "center" }, { head: "특기 사항", width: 5 }], { order: "학년" }),

    section("7. 봉사활동"),
    recordTable(
      "봉사활동",
      [
        grade,
        { head: "일자 또는 기간", width: 1.6 },
        { head: "장소 또는 주관 기관", width: 2 },
        { head: "활동 내용", width: 3 },
        { head: "시간", width: 0.8, align: "center" },
        { head: "누계", field: "시간[누계합산]", width: 0.8, align: "center" },
      ],
      { order: "학년" }
    ),
    // 합계는 한 번만 보인다: 반복 줄 뒤에 줄을 둘 수 없어 한 줄짜리 표를 따로 둔다(blocks.js 머리말).
    table({ columns: [8.2, 1.6], rows: [[head("시간 합계"), data(archivePath("봉사활동", "시간[합산]"), { align: "center" })]], repeat: archivePath("봉사활동"), max: 1 }),

    section("8. 교과 평가"),
    ...TERMS.flatMap((term) => [
      caption(term),
      evaluationTable(
        [
          { head: "학년도", key: "학년도", align: "center" },
          { head: "학년", key: "학년", width: 0.8, align: "center" },
          { head: "교과", key: SUBJECT_HEAD, width: 2 },
          { head: "점수", key: `${term}/점수`, width: 0.8, align: "center" },
          { head: "평가", key: `${term}/평가`, width: 0.8, align: "center" },
          { head: "자기평가", key: `${term}/자기평가`, width: 4 },
        ],
        // 그 학기에 들은 수업만: 수강이 있으면 단위수가 0이어도 값이 있다.
        { filters: [notEmpty(`${term}/단위수`)] }
      ),
    ]),
    // 멘토평가는 학년도마다 한 번 쓰는 항목(combineBy "year")이라 학기 표와 따로 둔다.
    caption("멘토평가"),
    evaluationTable(
      [
        { head: "학년도", key: "학년도", align: "center" },
        { head: "학년", key: "학년", width: 0.8, align: "center" },
        { head: "교과", key: SUBJECT_HEAD, width: 2 },
        { head: "멘토평가", key: "연도별/멘토평가", width: 5.6 },
      ],
      { filters: [notEmpty("연도별/멘토평가")] }
    ),

    section("9. 독서활동"),
    recordTable("독서활동", [grade, { head: "과목 또는 공통", width: 1.6 }, { head: "독서활동 상황", width: 6 }], { order: "학년" }),

    section("10. 행동특성 및 종합의견"),
    recordTable("행동특성 및 종합의견", [grade, { head: "행동특성 및 종합의견", field: "담임 의견", width: 8 }], { order: "학년" }),

    section("11. 진로 희망"),
    recordTable("진로 희망", [grade, { head: "진로 희망", width: 2 }, { head: "희망 사유", width: 6 }], { order: "학년" }),
  ];
  return { type: "print", title: PROJECT_RECORD_TITLE, data: body };
};
