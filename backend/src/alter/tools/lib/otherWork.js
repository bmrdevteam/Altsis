/**
 * 화면 갈래의 도구가 대상을 찾지 못했는데 사용자 말이 다른 업무를 말할 때 붙이는 말(#1976).
 * 기록 화면에서 「「62R 수업」을 삭제해 줘」가 기록 양식에서 찾고 「기록 양식에 없습니다」로 끝났다. 말이 연 업무(수업 운영)의
 * 도구는 이미 실려 있었다. 업무 낱말·도구는 업무 스킬 정의(skills/work/skills.js) 한 곳에서 읽는다.
 */
import { spokenWorkSkills } from "../../skills/work/index.js";

export const otherWorkNote = (ctx, family) => {
  const other = spokenWorkSkills(ctx?.userMessage ?? ctx?.message ?? "", ctx?.pageContext).filter((skill) => skill.family !== family);
  if (!other.length) return "";
  const tools = [...new Set(other.flatMap((skill) => skill.tools || []))].slice(0, 4);
  return ` 사용자 말은 ${other.map((skill) => `「${skill.name}」`).join("·")} 일입니다. 지금 화면의 도구에서 없다고 답하지 말고 ${tools.join(", ")} 가운데 맞는 도구로 찾으세요.`;
};
