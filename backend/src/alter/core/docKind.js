/**
 * 받는 사람에게 나가는 글의 계약(발행일·발신 학교·문의처)이 이 문서에 맞는가. No domain imports.
 * 요청의 낱말만 보면 「안내문 인쇄 40,000원」이 든 품의에도 안내문 계약이 걸려, 결재 문서에 발행일이 들어가고 답 끝에
 * 「문의처를 알려 주시면」이 붙었다(2026-12-26 teacher 10차 tc-draft-turns, 학생 안내문을 넣은 수행평가 계획도 같음).
 */
const PROPOSAL = "품의";
const DRAFTING = "기안";
const PLAN = "계획";
const ASSESSMENT = "평가";
const GUIDE = "안내";

const isApproval = (text) => text.includes(PROPOSAL) || text.includes(DRAFTING);

/** @param {{ signed?: boolean, match: RegExp }} contract */
export const fitsDocKind = (contract, { title = "", request = "" } = {}) => {
  if (!contract.signed) return true;
  const head = String(title || "");
  if (!head) return !isApproval(String(request || ""));
  if (isApproval(head)) return false;
  return contract.match.test(head) || head.includes(GUIDE) || !(head.includes(PLAN) || head.includes(ASSESSMENT));
};
