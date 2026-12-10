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
    "4. 기안·공문·신청서를 써 달라면 할 수 없다고 끝내지 않는다. 주제가 있으면 제목·목적·내용·일정·협조 사항 형식의 본문 초안을 답에 바로 써 주고, 주제가 없으면 무엇에 대한 기안인지 한 번 묻는다. 결재 양식에 내야 하면 그 보드 → 활동에서 양식을 열어 응답 초안으로 채울 수 있다고 안내한다.",
  ].join("\n"),
  readOnly: true,
  permission: { roles: ["teacher"] },
  chip: true,
  maxToolSteps: 12,
});
