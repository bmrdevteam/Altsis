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

const REPORT = "보고서";
const PLAN_DOC = "계획서";
const LETTER = "통신";
const TASK_ASSESSMENT = "수행평가";

/**
 * 부탁한 문서가 아니라 글에 나온 낱말로 종류를 골랐다. 「학부모 17명 참가 … 정산 보고서 써 줘」에 가정통신문 안내가, 「보고서 15점」이 든
 * 수행평가 채점 기준에 보고서 안내가 붙었다(2026-12-29 연습 ch-07a·22b·22d). 제목이 없을 때만 본다.
 */
const namesOther = (contract, text) => {
  if (contract.id === "report") return text.includes(TASK_ASSESSMENT);
  if (contract.id !== "parent-letter") return false;
  return (text.includes(REPORT) || text.includes(PLAN_DOC)) && !text.includes(GUIDE) && !text.includes(LETTER);
};

const VERSIONS = "초안|수정";
/** 제목이 보고서가 아니라 보고서의 양식·채점표·평가 계획이다(「탐구 보고서 수행평가 계획」). 검토가 여기에 「개선점·제언」 절을 지어 넣었다(2026-12-29 ch-22d·18d). */
const aboutReports = (head) => {
  const after = head.split(REPORT).at(-1).trim();
  return head.includes(REPORT) && /^\p{L}/u.test(after) && !VERSIONS.split("|").some((word) => after.startsWith(word));
};

const isApproval = (text) => text.includes(PROPOSAL) || text.includes(DRAFTING);

/** @param {{ id?: string, signed?: boolean, match: RegExp }} contract */
export const fitsDocKind = (contract, { title = "", request = "" } = {}) => {
  const head = String(title || "");
  if (!head && namesOther(contract, String(request || ""))) return false;
  if (contract.id === "report" && aboutReports(head)) return false;
  if (!contract.signed) return true;
  if (!head) return !isApproval(String(request || ""));
  if (isApproval(head)) return false;
  return contract.match.test(head) || head.includes(GUIDE) || !(head.includes(PLAN) || head.includes(ASSESSMENT));
};
