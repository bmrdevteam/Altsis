/**
 * 학생 지원: 학생 한 명의 기록과 평가를 읽고 지원 방안을 제안한다.
 * 열람 권한은 각 도구가 정한다. 스킬은 권한을 넓히지 않는다.
 */

import { z } from "zod";
import { defineSkill } from "../defineSkill.js";

export default defineSkill({
  id: "student-support",
  name: "학생 지원",
  description: "학생 한 명의 학교 기록과 평가 현황을 읽고 지원 방안을 제안합니다.",
  when: "특정 학생을 어떻게 도울지, 그 학생의 상황을 정리해 달라고 할 때",
  tools: ["get_student_records", "get_course_evaluations", "get_my_students"],
  input: z.object({ question: z.string() }).strict(),
  prompt: [
    "이 스킬은 학생 지원 절차를 따른다.",
    "1. get_student_records로 그 학생의 기록을 본다. 이름이 여럿 맞으면 사용자에게 고르게 하고 멈춘다.",
    "2. 수업 활동·수업 평가·수업 태도를 물으면 get_course_evaluations에 student(수업 이름이 있으면 course도)와 includeText를 넣어 그 학생이 듣는 내 수업들의 평가를 본다. 기록 양식에 없다고 바로 끝내지 않는다.",
    "   보드 활동 응답(과제·제출물)은 아직 읽는 도구가 없으니, 그 부분은 보드 → 활동 → 해당 활동의 기록에서 볼 수 있다고 안내한다.",
    "3. 결과에 나온 기록과 평가만 근거로 지원 방안을 2~4개 제안한다. 근거가 된 기록 항목을 함께 말한다.",
    "볼 권한이 없다는 결과면 그렇게만 말하고 다른 도구로 우회하지 않는다. 결과에 없는 사실, 진단, 가정 상황은 만들지 않는다.",
  ].join("\n"),
  readOnly: true,
  permission: { roles: ["teacher"] },
  chip: true,
  maxToolSteps: 12,
});
