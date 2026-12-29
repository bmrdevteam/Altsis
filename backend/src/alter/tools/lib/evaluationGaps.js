/**
 * 내 수업 평가 빈칸을 사람이 읽는 줄로. 하루 정리(get_my_day)와 붙여 넣은 학생 글의 턴 앞 사실(pastedSender)이 함께 쓴다.
 * 입력은 loadCourseEvaluations 결과. No DB.
 */

import { particle } from "../../core/particle.js";

/**
 * 평가 입력이 남은 내 수업을 한 줄씩: "2학년 과학(16명): 세특 16명, 수행평가 3명 비어 있음".
 * 학생 이름은 넣지 않는다(이름은 get_course_evaluations로 수업을 하나 골라 본다).
 */
export const evaluationGapLines = (courses = []) =>
  (courses || [])
    .map((course) => {
      const enrolled = Number(course?.enrolled);
      const teacherItems = (course?.items || []).filter((item) => item?.by !== "학생" && Number(item?.left) > 0);
      // 빠진 학생이 몇 명뿐인 항목이 '놓친 일'이고, 전원이 빈 항목은 아직 시작 전이다. 놓친 일을 앞에 둔다.
      const missed = teacherItems.filter((item) => !(enrolled > 0 && Number(item.left) >= enrolled));
      const fresh = teacherItems.filter((item) => enrolled > 0 && Number(item.left) >= enrolled);
      if (!teacherItems.length) return null;
      const parts = [
        ...missed.map((item) => `${item.label} ${item.left}명`),
        ...fresh.map((item) => `${item.label} ${item.left}명`),
      ];
      const size = Number.isFinite(enrolled) ? `(${enrolled}명)` : "";
      const freshNames = fresh.map((item) => item.label).join(", ");
      const tail = fresh.length && missed.length ? ` 비어 있음(${freshNames}${particle(freshNames, "은/는")} 아직 아무도 안 씀)` : " 비어 있음";
      return { line: `${course.classTitle}${size}: ${parts.join(", ")}${tail}`, missed: missed.length };
    })
    .filter(Boolean)
    .sort((a, b) => (b.missed > 0) - (a.missed > 0))
    .map(({ line }) => line);

/** 수업 전원이 빈 평가 항목(아직 시작 전): "2학년 과학 세부 능력 및 특기 사항" 꼴의 집합. */
export const notStartedLabels = (courses = []) => {
  const out = new Set();
  for (const course of courses || []) {
    const enrolled = Number(course?.enrolled);
    if (!(enrolled > 0)) continue;
    for (const item of course?.items || []) {
      if (item?.by !== "학생" && Number(item?.left) >= enrolled) out.add(`${course.classTitle} ${item.label}`);
    }
  }
  return out;
};

/**
 * 상담 학생의 내 수업 평가 빈칸 한 줄. loadCourseEvaluations({ student }) 결과의 두 모양(여러 수업·한 수업)을 다 읽는다.
 * "홍길동03 학생 평가 빈칸: 2학년 과학 수행평가" / 빈칸이 없으면 "홍길동03 학생 평가는 다 채워져 있음" / 못 찾으면 "".
 */
export const studentGapNote = (name, found, notStarted = new Set()) => {
  if (!name || !found) return "";
  const gaps = [];
  let seen = false;
  let skipped = 0;
  const take = (classTitle, student) => {
    if (!student || !String(student.name || "").includes(name)) return;
    seen = true;
    for (const label of student.missing || []) {
      // 반 전원이 아직 안 쓴 항목은 이 학생만의 빈칸이 아니다(상담 전에 챙길 일이 아님).
      if (notStarted.has(`${classTitle} ${label}`)) skipped += 1;
      else gaps.push(`${classTitle} ${label}`);
    }
  };
  if (found.detail) {
    const title = found.courses?.[0]?.classTitle || "";
    for (const student of found.students || []) take(title, student);
  } else {
    for (const course of found.courses || []) for (const student of course.students || []) take(course.classTitle, student);
  }
  if (!seen) return "";
  if (gaps.length) return `${name} 학생 평가 빈칸: ${gaps.slice(0, 4).join(", ")}`;
  return skipped ? `${name} 학생만 빠진 평가는 없음(반 전체가 아직 안 쓴 항목만 남음)` : `${name} 학생 평가는 다 채워져 있음`;
};


/**
 * 한 학생이 듣는 내 수업마다 평가 상태 한 조각: "2학년 과학: 수행평가 비어 있음(반 전체가 아직 안 쓴 항목: 세특)".
 * 학생의 부탁(제출 기한 연장 등)을 판단하려면 그 학생 평가가 지금 어떤지가 근거라서, 학생 글을 붙여 넣은 턴에 쓴다.
 * 그 학생이 내 수업에 없으면 [].
 */
export const studentEvaluationState = (name, found, notStarted = new Set()) => {
  if (!name || !found) return [];
  const out = [];
  const take = (classTitle, student) => {
    if (!student || !String(student.name || "").includes(name)) return;
    const mine = [];
    const fresh = [];
    for (const label of student.missing || []) {
      if (notStarted.has(`${classTitle} ${label}`)) fresh.push(label);
      else mine.push(label);
    }
    const own = (student.studentMissing || []).slice(0, 3);
    const parts = [];
    if (mine.length) parts.push(`${mine.slice(0, 4).join(", ")} 비어 있음`);
    if (own.length) parts.push(`학생이 낼 항목 ${own.join(", ")} 아직 안 냄`);
    if (!parts.length) parts.push(fresh.length ? "이 학생만 빠진 평가 없음" : "평가 다 채워짐");
    const tail = fresh.length ? `(반 전체가 아직 안 쓴 항목: ${fresh.slice(0, 3).join(", ")})` : "";
    out.push(`${classTitle}: ${parts.join(", ")}${tail}`);
  };
  if (found.detail) {
    const title = found.courses?.[0]?.classTitle || "";
    for (const student of found.students || []) take(title, student);
  } else {
    for (const course of found.courses || []) for (const student of course.students || []) take(course.classTitle, student);
  }
  return [...new Set(out)].slice(0, 4);
};
