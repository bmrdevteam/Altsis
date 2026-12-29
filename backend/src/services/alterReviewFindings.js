/**
 * 문서 점검 스킬에 넘기는 코드 확인 결과(없는 날짜·요일·합계·배점). 모델은 셈과 달력을 자주 놓친다. No DB.
 */
import { schoolTimeZone } from "../utils/schoolTime.js";
import { docFindings } from "./alterDocFindings.js";

const MAX_FINDINGS = 12;

export const reviewFindingsBlock = (text, academy, now = new Date()) => {
  const found = docFindings(text, { now, zone: schoolTimeZone({ academy }) }).slice(0, MAX_FINDINGS);
  if (!found.length) return "";
  return `

## 코드가 확인한 잘못 (모두 items에 needs_work로 넣으세요)
셈과 달력으로 확인한 것입니다. 해가 없는 날짜는 오늘과 가까운 해로 보았으니, 문서가 다른 해의 것이면 요일 지적은 빼세요.
${found.map((one) => `- ${one}`).join("\n")}`;
};
