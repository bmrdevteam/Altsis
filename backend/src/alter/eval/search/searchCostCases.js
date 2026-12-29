/**
 * 검색 비용 측정 질문. 질문 유형은 평가 사례(qualityCases)와 측정 기록에 나온 것에서 뽑았다.
 * 모델 답은 프롬프트를 보고 정한다: 필요한 표의 DDL이 프롬프트에 있으면 SQL, 없고 이름 목록만 있으면 NEED.
 *
 * sql(prompt, n): n번째(0부터) SQL 작성 호출의 답. result(sql): 가짜 실행 결과.
 */

const fence = (sql) => "```sql\n" + sql + "\n```";
const hasTable = (prompt, name) => prompt.includes(`CREATE TABLE "${name}" (`) || prompt.includes(`CREATE TABLE ${name} (`);

const rows = (n, make) => Array.from({ length: n }, (_, i) => make(i));

export const SEARCH_COST_CASES = [
  {
    id: "grade-counts",
    type: "학년별 인원",
    question: "학년별 재학생 수를 표로 보여 줘",
    sql: () => fence(`SELECT grade AS 학년, COUNT(DISTINCT user_id) AS "학생 수" FROM registrations WHERE role = 'student' GROUP BY grade ORDER BY grade`),
    result: () => ({ columns: ["학년", "학생 수"], rows: [1, 2, 3].map((g) => ({ 학년: String(g), "학생 수": 20 })) }),
  },
  {
    id: "eval-distribution",
    type: "성취도 분포",
    question: "2쿼터 성취도 분포 알려 줘",
    sql: () => fence(`SELECT "성취도", COUNT(DISTINCT student_id) AS "학생 수" FROM enrollment_evaluations GROUP BY "성취도" ORDER BY "성취도"`),
    result: () => ({ columns: ["성취도", "학생 수"], rows: ["A", "B", "C", "D", "E"].map((v, i) => ({ 성취도: v, "학생 수": 10 + i })) }),
  },
  {
    id: "archive-sum",
    type: "학생 기록 합계",
    question: "김가람 봉사 총 시간",
    sql: () => fence(`SELECT user_name, SUM(CAST("시간" AS REAL)) AS "총 시간" FROM archive_봉사활동 WHERE user_name = '김가람' GROUP BY user_name`),
    result: () => ({ columns: ["user_name", "총 시간"], rows: [{ user_name: "김가람", "총 시간": 12 }] }),
  },
  {
    id: "gender-by-grade",
    type: "학년별 남녀",
    question: "학년별 남녀 수",
    sql: () => fence(`SELECT grade AS 학년, "성별", COUNT(DISTINCT user_id) AS "학생 수" FROM archive_인적사항 GROUP BY grade, "성별" ORDER BY grade`),
    result: () => ({
      columns: ["학년", "성별", "학생 수"],
      rows: ["1", "2", "3"].flatMap((g) => ["남", "여"].map((s) => ({ 학년: g, 성별: s, "학생 수": 10 }))),
    }),
  },
  {
    id: "my-students",
    type: "내 수업 명단",
    question: "내 수업 수강생 명단 보여 줘",
    sql: () => fence(`SELECT class_title, student_name, student_grade FROM enrollments WHERE is_mine = 1 ORDER BY student_grade, student_name`),
    result: () => ({
      columns: ["class_title", "student_name", "student_grade"],
      rows: rows(30, (i) => ({ class_title: "공통 수학", student_name: `학생${i + 1}`, student_grade: String((i % 3) + 1) })),
    }),
  },
  {
    id: "ambiguous-average",
    type: "모호한 평균",
    question: "학생 평균 점수 알려 줘",
    sql: () => fence(`SELECT AVG(CAST("원점수" AS REAL)) AS "평균 점수", COUNT(*) AS "건수" FROM enrollment_evaluations`),
    result: () => ({ columns: ["평균 점수", "건수"], rows: [{ "평균 점수": 79.5, 건수: 240 }] }),
  },
  {
    id: "class-title-space",
    type: "수업명 표기 차이(0건 후 다시)",
    question: "공통수학 수강생 수",
    sql: (prompt, n) =>
      fence(
        `SELECT COUNT(DISTINCT student_id) AS "학생 수" FROM enrollments WHERE class_title = '${n === 0 ? "공통수학" : "공통 수학"}'`
      ),
    result: (sql) => ({ columns: ["학생 수"], rows: sql.includes("'공통수학'") ? [] : [{ "학생 수": 30 }] }),
  },
  {
    id: "true-zero",
    type: "진짜 0건",
    question: "3학년 정보 수업에서 평가 안 된 학생",
    sql: () =>
      fence(`SELECT student_name FROM enrollments WHERE student_grade = '3' AND class_title = '정보' AND has_evaluation = 0`),
    result: () => ({ columns: ["student_name"], rows: [] }),
  },
  {
    id: "no-sql-first",
    type: "첫 답에 SQL 없음",
    question: "1학년 학생 이름 목록",
    sql: (prompt, n) =>
      n === 0
        ? "1학년 학생 목록을 찾아 드릴게요."
        : fence(`SELECT user_name FROM registrations WHERE grade = '1' AND role = 'student' ORDER BY user_name`),
    result: () => ({ columns: ["user_name"], rows: rows(20, (i) => ({ user_name: `학생${i + 1}` })) }),
  },
  {
    id: "form-ratio",
    type: "활동 응답 비율",
    question: "컴퓨터 신청 비율",
    submissionTables: true,
    sql: (prompt) =>
      hasTable(prompt, "form_컴퓨터_신청")
        ? fence(`SELECT "컴퓨터", COUNT(*) AS "건수" FROM form_컴퓨터_신청 GROUP BY "컴퓨터"`)
        : "NEED: form_컴퓨터_신청",
    result: () => ({ columns: ["컴퓨터", "건수"], rows: [{ 컴퓨터: "신청", 건수: 33 }, { 컴퓨터: "미신청", 건수: 17 }] }),
  },
  {
    id: "survey-generic",
    type: "제목 없는 활동 질문(NEED)",
    question: "이번 활동에 응답한 학생 수",
    submissionTables: true,
    sql: (prompt) =>
      hasTable(prompt, "form_급식_만족도_설문")
        ? fence(`SELECT COUNT(DISTINCT respondent_id) AS "학생 수" FROM form_급식_만족도_설문`)
        : "NEED: form_급식_만족도_설문",
    result: () => ({ columns: ["학생 수"], rows: [{ "학생 수": 50 }] }),
  },
];

/** 설명 모델의 답(길이만 의미가 있다). */
export const SCRIPTED_SUMMARY =
  "현재 학기 기준으로 찾은 결과입니다. 표의 숫자는 권한 있는 행만 센 값이고, 합계는 서버가 계산한 값입니다. 더 좁혀 볼 수업이나 학년이 있으면 알려 주세요.";

/** 화면 검색(스킬 칩) 경로의 대화 기록과 학교 지침. 운영 평균 길이에 맞춘 가짜 글. */
export const UI_HISTORY = [
  { role: "user", content: "이번 학기 학년별 학생 수 알려 줘" },
  { role: "assistant", content: "1학년 20명, 2학년 20명, 3학년 20명입니다. 합계 60명(현재 학기 기준)." },
  { role: "user", content: "고마워. 그럼 성취도도 볼 수 있어?" },
  { role: "assistant", content: "네, 어떤 수업의 성취도를 볼까요? 수업명을 알려 주시면 분포를 찾아 드릴게요." },
];

export const UI_GUIDELINES = "학년 표기는 숫자만 씁니다. 학생 이름은 성과 이름을 모두 적습니다. ".repeat(20);
