/**
 * 미리 거르기 시험의 작은 학교와 SQL 모음. 표의 행은 검색이 올리는 모양(가상 열) 그대로다.
 * 1학년 2명·2학년 1명이라 1학년 비율은 66.7%, 1학년이 아닌 학생은 1명이다(2026-12-25 점검의 수).
 */

const REGISTRATIONS = [
  { user_id: "u1", user_name: "가학생", role: "student", grade: "1학년", year: "2026학년도", term: "1학기" },
  { user_id: "u2", user_name: "나학생", role: "student", grade: "1학년", year: "2026학년도", term: "1학기" },
  { user_id: "u3", user_name: "다학생", role: "student", grade: "2학년", year: "2026학년도", term: "1학기" },
  { user_id: "t1", user_name: "김교사", role: "teacher", grade: "", year: "2026학년도", term: "1학기" },
];

const ENROLLMENTS = [
  { student_id: "u1", student_name: "가학생", student_grade: "1학년", class_title: "수학", point: 3 },
  { student_id: "u1", student_name: "가학생", student_grade: "1학년", class_title: "과학", point: 2 },
  { student_id: "u2", student_name: "나학생", student_grade: "1학년", class_title: "과학", point: 2 },
  { student_id: "u3", student_name: "다학생", student_grade: "2학년", class_title: "수학", point: 3 },
];

const SYLLABI = [
  { class_title: "수학", creator_name: "김교사", point: 3, year: "2026학년도" },
  { class_title: "과학", creator_name: "이교사", point: 2, year: "2026학년도" },
];

const EVENTS = [
  { title: "방학식", scope: "school", start: "2026-12-24", end: "2026-12-24" },
  { title: "상담", scope: "personal", start: "2026-12-20", end: "2026-12-21" },
];

export const SEARCH_TABLES = {
  registrations: REGISTRATIONS,
  enrollments: ENROLLMENTS,
  syllabi: SYLLABI,
  calendar_events: EVENTS,
};

/** 점검에서 틀린 수가 재현된 세 꼴과 맞는 답. */
export const REPORTED = [
  {
    name: "비율의 분모는 거르지 않는다",
    sql: "SELECT ROUND(100.0 * (SELECT COUNT(*) FROM registrations WHERE role = 'student' AND grade = '1학년') / COUNT(*), 1) AS n FROM registrations WHERE role = 'student'",
    answer: 66.7,
  },
  {
    name: "NOT 안의 등호는 거르는 조건이 아니다",
    sql: "SELECT COUNT(*) AS n FROM registrations WHERE role = 'student' AND NOT grade = '1학년'",
    answer: 1,
  },
  {
    name: "UNION 한쪽의 조건을 다른 쪽에 걸지 않는다",
    sql: "SELECT SUM(c) AS n FROM (SELECT COUNT(*) AS c FROM registrations WHERE grade = '1학년' UNION ALL SELECT COUNT(*) AS c FROM registrations WHERE role = 'student')",
    answer: 5,
  },
];

/** 미리 걸러도 답이 같아야 하는 SQL. 하나라도 다르면 검색이 틀린 숫자를 답한다. */
export const SAME_ANSWER_SQL = [
  ...REPORTED.map((one) => one.sql),
  // NOT
  "SELECT user_name FROM registrations WHERE NOT (grade = '1학년' AND role = 'student')",
  "SELECT user_name FROM registrations WHERE grade NOT IN ('1학년')",
  "SELECT user_name FROM registrations WHERE (grade = '1학년') = 0",
  "SELECT user_name FROM registrations WHERE grade = '1학년' IS NOT 1",
  "SELECT user_name FROM registrations WHERE NOT(grade) = '1학년' OR grade = '2학년'",
  "SELECT COUNT(*) FROM registrations WHERE NOT grade = '1학년'",
  // CASE·BETWEEN·OR
  "SELECT user_name FROM registrations WHERE CASE WHEN role = 'student' AND grade = '1학년' THEN 0 ELSE 1 END",
  "SELECT title FROM calendar_events WHERE CASE WHEN end = '2026-12-24' AND scope = 'school' AND 1 THEN 0 ELSE 1 END",
  "SELECT title FROM calendar_events WHERE end = '2026-12-21' OR scope = 'school'",
  "SELECT student_name FROM enrollments WHERE point BETWEEN 0 AND student_grade = '1학년'",
  "SELECT student_name FROM enrollments WHERE point BETWEEN 1 AND 3 AND student_grade = '1학년'",
  "SELECT user_name FROM registrations WHERE (grade = '1학년' OR grade = '2학년') AND role = 'student'",
  "SELECT user_name FROM registrations WHERE role = 'student' AND (grade = '1학년' OR user_name = '다학생')",
  "SELECT user_name FROM registrations WHERE role = 'student' AND (grade = '1학년' AND year = '2026학년도')",
  // 글자 비교 방식·이어 붙이기
  "SELECT user_name FROM registrations WHERE grade = '1' || '학년'",
  "SELECT user_name FROM registrations WHERE role = 'STUDENT' COLLATE NOCASE",
  "SELECT user_name FROM registrations WHERE lower(role) = 'student'",
  "SELECT user_name FROM registrations WHERE grade = ''",
  "SELECT user_name FROM registrations WHERE grade IN ('', '2학년')",
  "SELECT user_name FROM registrations WHERE user_name = 'x'' OR grade = ''1학년'",
  "SELECT user_name FROM registrations /* WHERE grade = '2학년' */ WHERE role = 'student' -- AND grade = '1학년'",
  "SELECT user_name, 'WHERE grade = ''1학년''' AS memo FROM registrations",
  // 같은 열에 조건 둘
  "SELECT COUNT(*) FROM registrations WHERE grade = '1학년' AND grade = '2학년'",
  "SELECT COUNT(*) FROM registrations WHERE grade IN ('1학년', '2학년') AND grade IN ('2학년', '3학년')",
  // 서브쿼리
  "SELECT 1.0 * COUNT(*) / (SELECT COUNT(*) FROM registrations) FROM registrations WHERE grade = '1학년'",
  "SELECT class_title FROM syllabi WHERE class_title IN (SELECT class_title FROM enrollments WHERE student_grade = '2학년')",
  "SELECT user_name FROM registrations r WHERE NOT EXISTS (SELECT 1 FROM enrollments e WHERE e.student_id = r.user_id AND e.class_title = '수학')",
  "SELECT user_name FROM registrations WHERE user_id NOT IN (SELECT student_id FROM enrollments WHERE class_title = '수학') AND role = 'student'",
  "SELECT g, c FROM (SELECT grade AS g, COUNT(*) AS c FROM registrations WHERE role = 'student' GROUP BY grade) WHERE g = '1학년'",
  "SELECT (SELECT COUNT(*) FROM enrollments WHERE student_grade = '1학년') AS a, (SELECT COUNT(*) FROM enrollments WHERE student_grade = '2학년') AS b",
  "SELECT COUNT(*) FROM enrollments WHERE student_grade = '1학년' AND point > (SELECT AVG(point) FROM enrollments)",
  "WITH a AS (SELECT 1) SELECT COUNT(*) FROM registrations WHERE NOT grade = '1학년'",
  // UNION·INTERSECT·EXCEPT
  "SELECT user_name FROM registrations WHERE grade = '1학년' UNION SELECT user_name FROM registrations WHERE role = 'teacher'",
  "SELECT user_name FROM registrations EXCEPT SELECT user_name FROM registrations WHERE grade = '1학년'",
  "SELECT user_name FROM registrations WHERE role = 'student' EXCEPT SELECT student_name FROM enrollments WHERE class_title = '수학'",
  "SELECT student_name FROM enrollments WHERE class_title = '수학' INTERSECT SELECT student_name FROM enrollments WHERE class_title = '과학'",
  // 조인
  "SELECT a.user_name, b.user_name FROM registrations a JOIN registrations b ON a.year = b.year WHERE a.grade = '1학년'",
  "SELECT r.user_name, e.class_title FROM registrations r LEFT JOIN enrollments e ON e.student_id = r.user_id AND e.class_title = '수학' WHERE r.role = 'student'",
  "SELECT r.user_name FROM registrations r LEFT JOIN enrollments e ON e.student_id = r.user_id WHERE e.class_title = '수학'",
  "SELECT r.user_name FROM registrations r LEFT JOIN enrollments e ON e.student_id = r.user_id AND e.class_title = '수학' WHERE e.student_id IS NULL",
  "SELECT s.creator_name, COUNT(*) FROM enrollments e JOIN syllabi s USING (class_title) WHERE class_title = '수학' GROUP BY s.creator_name",
  "SELECT r.user_name, s.class_title FROM registrations r, syllabi s WHERE r.grade = '2학년' AND s.class_title = '과학'",
  // 묶음·창 함수·순서
  "SELECT grade, COUNT(*) FROM registrations WHERE role = 'student' GROUP BY grade HAVING grade = '2학년'",
  "SELECT DISTINCT student_grade, COUNT(*) FILTER (WHERE class_title = '수학') OVER (PARTITION BY student_grade) FROM enrollments ORDER BY 1",
  "SELECT grade, 100.0 * COUNT(*) / SUM(COUNT(*)) OVER () FROM registrations WHERE role = 'student' GROUP BY grade ORDER BY grade",
  "SELECT 100.0 * SUM(CASE WHEN grade = '1학년' THEN 1 ELSE 0 END) / COUNT(*) FROM registrations WHERE role = 'student'",
  "SELECT 100.0 * SUM(grade = '1학년') / COUNT(*) FROM registrations WHERE role = 'student'",
  'SELECT "user_name" FROM "registrations" WHERE "registrations"."grade" = \'1학년\' ORDER BY user_name LIMIT 1',
  "SELECT COUNT(*) FROM registrations WHERE grade = '1학년' LIMIT 1 OFFSET 1",
];
