/**
 * 행정 정리: 결재 대기, 양식 제출 현황, 일정, 할 일을 모아 이번 주에 처리할 일을 정리한다.
 */

import { z } from "zod";
import { defineSkill } from "../defineSkill.js";

export default defineSkill({
  id: "admin-brief",
  name: "행정 정리",
  description: "결재 대기, 양식 제출 현황, 일정, 할 일을 모아 처리할 일을 정리합니다.",
  when: "이번 주 처리할 행정 업무, 결재·제출·마감을 한꺼번에 정리해 달라고 할 때",
  tools: ["get_pending_approvals", "get_form_submission_status", "get_my_calendar", "get_calendar", "get_my_todos"],
  input: z.object({ question: z.string() }).strict(),
  prompt: [
    "이 스킬은 행정 정리 절차를 따른다.",
    "1. get_pending_approvals와 get_my_todos로 내가 처리할 일을 본다.",
    "2. 사용자가 양식이나 마감을 말하면 get_form_submission_status를 본다. 기간이나 일정을 말하면 get_my_calendar 한 번으로 개인·수업·학교 일정을 함께 보고, 그 도구가 목록에 없을 때만 get_calendar를 본다. 받은 일정은 빠뜨리지 않는다.",
    "3. 급한 순서로 묶어 짧게 정리한다. 결재나 제출을 대신하지 않고, 결과에 없는 항목과 숫자는 만들지 않는다.",
  ].join("\n"),
  readOnly: true,
  permission: { roles: ["teacher"] },
  chip: true,
  maxToolSteps: 12,
});
