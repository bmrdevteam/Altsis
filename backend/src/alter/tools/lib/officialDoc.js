/**
 * 낼 양식이 없어 문서로 쓰는 기안·품의와, 바깥에 보내는 공문의 꼴(2026-12-26 teacher tc-draft-*). 양식에 내는 기안은 작성 규칙을
 * 받아(formalSheet.js) 꼴이 맞았는데, 문서로 쓰면 번호 항목·수신·「끝.」 없이 보고서처럼 나왔다. 같은 학교 규칙을 여기서도 싣는다.
 */
import { writingRulesText } from "../../../services/schoolWritingRules.js";
export { withLetterEnd } from "../../../services/docForm/official.js";
import { dataBlock } from "../../core/untrusted.js";
import { rulesFor } from "./formalSheet.js";

const RULES_MAX = 6000;

const SHAPE = `- 맨 위에 「수신」(학교 안 결재는 내부결재, 바깥 기관은 그 기관의 장)과 「제목」 한 줄씩. 모르는 문서 번호·결재란·담당자 칸은 만들지 말고, 꼭 필요한 것만 답에서 알리세요.
- 본문은 # 제목 없이 번호로: 1. → 가. → 1) → 가). 첫 항목은 무엇을 왜 하려는지 한 문장. 「관련」은 사용자가 근거 문서를 말했을 때만 씁니다.
- 날짜는 2027. 1. 21.(목), 시각은 24시각(08:30~16:00). 돈은 산출 내역을 표로 쓰고 합계는 금1,191,000원(금일백일십구만일천원)처럼 한 번 씁니다.
- 참가자가 나누어 내는 돈은 1인 부담액까지 셈해 쓰고, 나누는 사람은 실제로 내는 사람(보통 학생)만 세고, 나누어떨어지지 않으면 몇 원 단위로 올렸는지 실제 셈대로 적고(12,340원 → 12,400원은 100원 단위 올림) 남는 돈을 답에 알리세요.
- 학생이 학교 밖으로 나가는 일의 결재 글은 인솔·비상 연락·사고 대응을 적은 안전 대책 항목을 두세요. 바깥 기관에 보내는 공문에는 받는 쪽이 알 필요가 없는 우리 학교 안의 대책을 적지 않습니다. 말하지 않은 인솔 인원이나 연락처는 지어내지 마세요.
- 모르는 값은 「정보 없음」·「(추후 안내)」 칸이나 「확인 후 적음」 같은 괄호 문구로 채우지 말고 그 칸을 빼고 답에서 한 줄로 알리세요.
- 붙임은 사용자가 말했거나 그 일에 꼭 필요한 것만 「붙임  1. ○○ 1부.」로. 본문(붙임이 있으면 붙임) 마지막 글 뒤에 두 칸 띄고 「끝.」
- 외부 강사·이동·숙박처럼 규정이 걸린 일은 갖출 서류와 확인할 일을 답에 한 줄로 알리세요. 규정 조항·지급 기준은 지어내지 마세요.
- 맞는 결재 양식이 없으면 답 끝에 한 줄로만 알리세요. 사용자는 교직원이니 선생님께 요청하라고 하지 마세요.`;
export const OFFICIAL_SHAPE = `[기안·공문의 꼴] write_document로 쓰면 이 꼴로 쓰세요. 자료 writing_rules 칸이 있으면 그 학교 규칙이 먼저입니다.\n${SHAPE}`;

/** @returns {Promise<{ note: string, data: string }>} data는 학교 라이브러리 글이라 데이터 칸으로 준다. */
export const officialDoc = async (ctx) => {
  const rules = await rulesFor(ctx).catch(() => null);
  const text = rules ? writingRulesText(rules) : "";
  return { note: OFFICIAL_SHAPE, data: text ? dataBlock("writing_rules", text, { notice: "", maxChars: RULES_MAX }) : "" };
};

/** 문서 스킬에 맡길 때(runners/chat/docDelegate.js) 함께 보내는 꼴과 학교 규칙. 스킬에는 답이 따로 없어 알릴 말의 자리를 일러 준다. */
export const officialGuide = async (ctx) => {
  const rules = await rulesFor(ctx).catch(() => null);
  const text = rules ? writingRulesText(rules).slice(0, RULES_MAX) : "";
  return [
    `[기안·공문의 꼴] 이 꼴로 씁니다.${text ? " 아래 학교 작성 규칙이 먼저입니다." : ""} 「답에서 알리라」는 것은 본문이 아니라 교사에게 할 말에 적습니다. 결재 양식이 없다는 말은 화면이 따로 알리니 적지 않습니다.\n${SHAPE}`,
    text && `[학교 작성 규칙]\n${text}`,
  ].filter(Boolean).join("\n\n");
};
