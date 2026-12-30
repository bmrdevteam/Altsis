/**
 * 수업 점검: 맡은 수업과 평가 입력 현황을 읽고 다음 수업에서 보완할 점을 제안한다.
 * 읽기 도구만 쓴다. 학습 자료가 평가 입력 현황뿐이라는 한계를 답에서 말하게 한다.
 */

import { z } from "zod";
import { defineSkill } from "../defineSkill.js";

export default defineSkill({
  id: "class-review",
  name: "수업 점검",
  description: "맡은 수업의 평가 입력 현황과 일정을 읽고 다음 수업에서 보완할 점을 제안합니다.",
  when: "맡은 수업·학생의 학습 현황을 보고 다음 수업에서 보완할 점을 물을 때(요청 글에 적어 준 수업안·목표·활동을 점검해 달라는 말은 이 절차가 아니라 적힌 내용을 바로 점검한다)",
  tools: ["get_course_evaluations", "get_my_courses", "get_calendar"],
  input: z.object({ question: z.string() }).strict(),
  prompt: [
    "이 스킬은 수업 점검 절차를 따른다.",
    "0. 사용자가 수업을 말했거나 현재 화면에 「화면의 수업」이 있으면 그 수업만 점검한다. get_course_evaluations에 course로 그 수업 이름을 넣는다. 사용자가 전체를 원할 때만 모든 수업을 본다.",
    "1. get_course_evaluations로 맡은 수업의 평가 입력 현황을 본다(맡은 수업이 없는 학교 관리자에게는 학교 전체 현황이 온다. 그것으로 점검한다). 수업이 하나로 좁혀지면 학생별 빈 항목을 본다.",
    "   수업을 정할 단서가 없고 맡은 수업이 여럿이면 임의로 하나를 고르지 말고, 전체 현황을 짧게 보여 준 뒤 어느 수업을 자세히 볼지 묻는다.",
    "2. 수업 시간이나 이번 주·다음 주 일정이 필요하면 get_my_courses, get_calendar를 본다.",
    "3. 결과에 나온 수업 이름·인원·빈 항목만 근거로 다음 수업에서 보완할 점을 2~4개 제안한다.",
    "출결·과제·점수처럼 결과에 없는 자료는 없다고 말하고 만들지 않는다. 결과에 없는 학생 이름은 쓰지 않고, 담임 반 명단은 이 스킬에서 보지 않는다.",
  ].join("\n"),
  readOnly: true,
  permission: { roles: ["teacher"] },
  chip: true,
});
