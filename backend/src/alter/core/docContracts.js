/**
 * 문서 종류별 계약.
 * 초안 뒤 결정적 검사(무엇이 빠졌는지)와 초안 검토(빠진 것만 콕 집어 채우게)가 같은 계약을 쓴다.
 * 에이전트 프롬프트에 종류별 규칙을 한 줄씩 덧붙이지 않고 여기서 늘린다(저가 모델은 규칙이 늘수록 덜 지킨다).
 * 검사는 느슨한 낱말 찾기다. 빠졌다고 나오면 검토에 넘길 뿐 초안을 막지 않는다.
 */

/**
 * @typedef {{ label: string, test: RegExp }} ContractPart
 * @typedef {{ id: string, name: string, match: RegExp, parts: ContractPart[], signed?: boolean }} DocContract
 */

const DATE = /\d{1,2}\s*월\s*\d{1,2}\s*일|\d{4}[-./]\d{1,2}[-./]\d{1,2}|\d{1,2}\/\d{1,2}|추후\s*안내|미정/;

/** @type {DocContract[]} */
export const DOC_CONTRACTS = [
  {
    id: "minutes",
    name: "회의록",
    match: /회의록|협의록|회의\s*결과|minutes/i,
    parts: [
      { label: "일시", test: /일시|날짜|일자/ },
      { label: "장소", test: /장소/ },
      { label: "참석자", test: /참석/ },
      { label: "안건별 논의와 결정", test: /결정|합의|결론/ },
      { label: "할 일 표(할 일 | 담당 | 기한)", test: /\|[^\n]*담당[^\n]*\|/ },
      { label: "다음 회의", test: /다음\s*회의|차기\s*회의/ },
    ],
  },
  {
    id: "parent-letter",
    name: "가정통신문",
    match: /가정\s*통신|학부모|보호자|parents?\b|newsletter/i,
    signed: true,
    parts: [
      { label: "발행일", test: DATE },
      { label: "신청·회신 방법", test: /신청|회신|제출|방법|절차|reply|register|sign\s*up/i },
      { label: "문의처", test: /문의|연락|contact|questions?/i },
      { label: "학교장 명의", test: /학교장|교장|principal/i },
    ],
  },
  {
    id: "notice",
    name: "안내문",
    match: /안내문|안내\s*글|공지|notice|announcement/i,
    signed: true,
    parts: [
      { label: "대상", test: /대상|for\s+(all|students|parents)|who/i },
      { label: "일시", test: DATE },
      { label: "방법·절차", test: /방법|절차|신청|준비|how\s+to|steps?/i },
      { label: "문의처", test: /문의|연락|contact|questions?/i },
    ],
  },
  {
    id: "lesson-plan",
    name: "수업 계획안",
    match: /수업\s*(계획|지도안|설계)|교수\s*학습|lesson\s*plan/i,
    parts: [
      { label: "학습 목표", test: /목표|objective/i },
      { label: "준비물·자료", test: /준비|자료|material/i },
      { label: "도입·전개·정리 단계와 시간", test: /도입|전개|정리|warm[- ]?up|wrap[- ]?up/i },
      { label: "평가 방법", test: /평가|assessment/i },
    ],
  },
  {
    id: "report",
    name: "보고서",
    match: /보고서|결과\s*보고|report/i,
    parts: [
      { label: "목적·개요", test: /목적|개요|배경|purpose|overview/i },
      { label: "결과", test: /결과|성과|result/i },
      { label: "개선점·제언", test: /제언|개선|시사점|향후|next\s+steps|recommend/i },
    ],
  },
  {
    id: "plan",
    name: "계획서",
    match: /계획서|운영\s*계획|plan\b/i,
    parts: [
      { label: "목적", test: /목적|purpose/i },
      { label: "일정", test: DATE },
      { label: "대상·인원", test: /대상|인원|participants?/i },
      { label: "세부 운영", test: /운영|진행|방법|세부/ },
      { label: "유의 사항", test: /유의|주의|안전|note/i },
    ],
  },
];

/** 요청과 제목으로 계약을 고른다. 없으면 null(일반 문서). */
export const contractFor = ({ title = "", request = "" } = {}) => {
  const head = String(title || "");
  return (
    DOC_CONTRACTS.find((row) => row.match.test(head)) ||
    DOC_CONTRACTS.find((row) => row.match.test(String(request || ""))) ||
    null
  );
};

/**
 * 계약에서 빠진 항목. 사실(학교 이름)이 있으면 발신 학교도 본다.
 * @param {DocContract|null} contract
 * @param {string} content
 * @param {{ schoolName?: string }} [facts]
 */
export const missingParts = (contract, content, facts = {}) => {
  if (!contract) return [];
  const text = String(content || "");
  const missing = contract.parts.filter((part) => !part.test.test(text)).map((part) => part.label);
  const school = String(facts.schoolName || "").trim();
  if (contract.signed && school && !text.includes(school)) missing.push(`발신 학교 이름(${school})`);
  return [...new Set(missing)];
};
