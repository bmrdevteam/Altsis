/**
 * One capability list for tools, procedural skills, and draft skills.
 * Draft skills are metadata only. Their HTTP executors stay on the old path
 * until the dispatch channel is wired.
 */

import { resolveSkillMeta } from "../core/skillMeta.js";
import { listTools } from "../tools/registry.js";
import { listSkills } from "./registry.js";

const STAFF = ["owner", "admin", "manager", "teacher"];
const FORM_ROLES = ["owner", "admin", "manager"];

/**
 * needs: 실행기가 화면 문맥(pageContext)에서 꼭 읽는 값. "a|b"는 둘 중 하나면 된다.
 * needsWhere: 그 값이 없을 때 사용자에게 알려 줄, 이 일을 할 수 있는 화면.
 * 규칙 분기가 문맥 없이 실행기를 부르면 4xx 코드만 돌아와 "입력값을 확인해 주세요."로 끝났다(2026-12-11).
 * saveTool: 초안을 저장하는 쓰기 도구. 있으면 초안 뒤 카드가 "반영"(저장 없음)이 아니라 그 도구의 저장 카드다
 *   (부팅 경로의 registerDispatchSaver가 잇는다. 2026-12-12 세특 초안이 저장되지 않던 빈칸).
 */
const draft = ({ needs = [], needsWhere = "", applyOn = "", saveTool = "", evidence = [], covers = "", ...partial }) => ({
  ...resolveSkillMeta({
    kind: "draft",
    channel: "dispatch",
    costTier: "low",
    studentAllowed: false,
    requiredRoles: STAFF,
    reversible: true,
    piiSensitive: false,
    allowedTools: [],
    ...partial,
  }),
  needs,
  needsWhere,
  applyOn,
  ...(saveTool ? { saveTool } : {}),
  // 실행기가 초안 근거로 스스로 읽는 자료. courseActivity: 그 수업 보드 활동 결과(services/courseActivityEvidence.js).
  ...(evidence.length ? { evidence } : {}),
  // 이 칩이 맡는 일의 말(정규식 원문). 칩을 고른 대화에서 이 말이 나오면 다른 스킬 말이 섞여도 칩 일로 본다
  // (policy/chipScope.js). "평가계획 초안"이 평가 스킬 말로 읽혀 수업 칩이 늘 거절했다(#807).
  ...(covers ? { covers } : {}),
});

/**
 * UI draft skills that are not defineSkill entries.
 * form-draft's HTTP path still checks admin and manager only.
 * Owner is listed here so stage 2 can follow the confirmed allow table.
 */
export const DISPATCH_SKILLS = [
  draft({
    id: "syllabus-draft",
    covers: "강의\\s*계획|수업\\s*계획|학습\\s*(내용|목표)|주\\s*차|차시|평가\\s*(계획|방법|기준|비율)|개설\\s*배경|총괄\\s*목표|교재|수업\\s*(소개|개요|초안)",
    title: "수업",
    description: "강의계획서 항목 초안",
    screens: ["syllabus-edit"],
    // 수업 개설·수정 화면이 아니어도 dispatch 문맥 단계가 수업과 양식을 찾아 채운다(syllabusDraftTarget).
    // 화면 밖 초안만 저장 카드를 낸다. 화면 안 초안은 화면에 반영해 화면에서 저장한다(syllabusDraftSave).
    needs: ["formSyllabus"],
    needsWhere: "수업 개설·수정 화면",
    saveTool: "save_syllabus_info",
  }),
  draft({
    id: "evaluation-draft",
    covers: "세특|세부\\s*능력|특기\\s*사항|평가\\s*(글|의견|문구|초안)|멘토\\s*(평가|의견)",
    title: "평가",
    description: "평가 항목 초안(그 수업 보드 활동 결과를 근거로 읽음)",
    screens: ["evaluation"],
    // 평가 탭이 아니어도 dispatch 문맥 단계가 수업을 찾아 채운다(evaluationDraftTarget).
    needs: ["syllabusId"],
    needsWhere: "그 수업의 평가 화면",
    saveTool: "save_course_evaluations",
    evidence: ["courseActivity"],
  }),
  draft({
    id: "archive-draft",
    covers: "기록|관찰|생활\\s*기록|행특|행동\\s*특성",
    title: "기록",
    description: "학생 기록 초안",
    screens: ["archive"],
    // 학생 기록 화면이 아니어도 dispatch 문맥 단계가 항목과 학생을 찾아 채운다(archiveDraftTarget).
    needs: ["archiveLabel|label"],
    needsWhere: "학생 기록 화면에서 기록 항목을 연 상태",
    piiSensitive: true,
    saveTool: "save_student_records",
  }),
  draft({
    id: "document-draft",
    title: "문서",
    description: "보드 문서 초안",
    screens: ["document"],
  }),
  draft({
    id: "document-review",
    title: "문서 점검",
    description: "문서 점검 리포트",
    screens: ["docs"],
  }),
  draft({
    id: "form-response-draft",
    covers: "응답|신청서|기안|사유",
    title: "응답",
    description: "이미 있는 양식(신청서·기안 등)에 낼 응답 초안(제목·본문·결재자·회람 칸 채우기). 그 양식 응답 화면에서만 쓸 수 있음",
    screens: ["form-response"],
  }),
  draft({
    id: "activity-draft",
    covers: "활동|퀴즈|과제|문항|설문|루브릭",
    title: "활동",
    description: "활동 양식 초안",
    screens: ["activity"],
    // 활동 초안은 활동 편집 화면에서만 반영된다. 다른 화면에서는 보드에 바로 만드는 쓰기 도구로 간다.
    applyOn: "activity",
  }),
  draft({
    id: "form-draft",
    covers: "양식|서식|문항|칸|신청서|설문",
    title: "양식",
    // 모델이 use_skill에서 고르는 기준이다. "조퇴 기안 써 줘"를 새 양식 설계로 오해하지 않게 한다.
    description: "새 양식(서식 틀) 설계 초안. 신청서·기안·결재 문서를 써서 내는 요청에는 쓰지 않음",
    requiredRoles: FORM_ROLES,
    screens: ["form-editor"],
  }),
  draft({
    id: "assessment-grade",
    covers: "채점|점수|배점|피드백",
    title: "채점",
    description: "채점 초안",
    screens: ["assessment-grade"],
    needs: ["formId"],
    needsWhere: "그 활동의 채점 화면",
    piiSensitive: true,
  }),
];

const withSource = (meta, source) => ({ ...meta, source });

export const listCapabilities = () => [
  ...listTools().map((tool) => withSource(tool.meta, "tool")),
  ...listSkills().map((skill) => withSource(skill.meta, "skill")),
  ...DISPATCH_SKILLS.map((meta) => withSource(meta, "dispatch")),
];

export const getCapability = (id) =>
  listCapabilities().find((item) => item.id === String(id || "")) || null;

/**
 * 이 초안 스킬의 결과를 지금 화면에 반영할 수 있는가. applyOn이 없으면 어디서든 된다.
 * 2026-12-12: 화면 밖에서 "퀴즈 만들어 줘"를 규칙이 활동 초안으로 넘기면, 반영 버튼이 없는 미리보기만 남아
 * 교사가 활동 화면을 열고 다시 말해야 했다. 그런 턴은 모델에 넘겨 보드에 바로 만드는 도구를 쓰게 한다.
 */
export const draftAppliesHere = (skillId, pageContext) => {
  const applyOn = getCapability(skillId)?.applyOn || "";
  if (!applyOn) return true;
  return String(pageContext?.pageType || "") === applyOn;
};
