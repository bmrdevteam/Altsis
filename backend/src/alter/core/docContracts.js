import { KNOWLEDGE_RULE } from "./knowledgeRule.js";
import { issueDateLabel, meetingDateLabel } from "./koDates.js";
import { particle } from "./particle.js";
import { sentenceLanguage } from "./answerLanguage.js";
import { fitsDocKind } from "./docKind.js";
import { lessonsIn } from "./lessonSpan.js";

/**
 * 문서 종류별 계약.
 * 초안 뒤 결정적 검사(무엇이 빠졌는지)와 초안 검토(빠진 것만 콕 집어 채우게)가 같은 계약을 쓴다.
 * 에이전트 프롬프트에 종류별 규칙을 한 줄씩 덧붙이지 않고 여기서 늘린다(저가 모델은 규칙이 늘수록 덜 지킨다).
 * 검사는 느슨한 낱말 찾기다. 빠졌다고 나오면 검토에 넘길 뿐 초안을 막지 않는다.
 *
 * 항목은 두 가지다. 요청·자료로 채울 수 있는 구조 항목과, 사용자만 아는 사실이 있어야 하는 항목(fact).
 * 사실 항목은 검토자가 '(추후 안내)' 같은 자리표시로 채우지 않고 사용자에게 묻는다(2026-12-11 실측: 문의처·학교장 성명 자리표시).
 * when이 있으면 요청이 그 일을 말할 때만 본다(조기 하교 안내에 '신청 방법'은 필요 없다). single은 한 차시 문서에서만 본다.
 * @typedef {{ label: string, en?: string, test: RegExp, fact?: boolean, when?: RegExp }} ContractPart
 * record가 있으면 기록으로 남는 문서다. 날짜를 해까지 한 꼴로 적는다(core/koDates.recordDates).
 * knowledge가 있으면 교과 지식이 들어가야 하는 문서다(개념·예시·발문을 일반론으로 두지 않는다).
 * @typedef {{ id: string, name: string, match: RegExp, parts: ContractPart[], signed?: boolean, reusable?: boolean, record?: boolean, knowledge?: boolean }} DocContract
 */

const DATE = /\d{1,2}\s*월\s*\d{1,2}\s*일|\d{4}\s*[-./]\s*\d{1,2}\s*[-./]\s*\d{1,2}|\d{1,2}\/\d{1,2}|추후\s*안내|미정/;
/** 영어 날짜도 일시로 본다(Friday, December 18 / Dec 18). */
const DATE_ANY = new RegExp(
  `${DATE.source}|\\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?\\s+\\d{1,2}\\b|\\b(mon|tues|wednes|thurs|fri|satur|sun)day\\b`,
  "i"
);
/** 요청이 신청·회신·참가를 말하는가. 이때만 '신청 방법'을 본다. */
const REPLY_ASKED = /신청|회신|참가|참석\s*여부|동의|제출|희망|접수|예약|reply|rsvp|register|sign\s*up|permission/i;

/**
 * 요청이 학생이 함께 가거나 모이는 행사를 말하는가(체험학습·수련회·발표회 따위).
 * 2026-12-12 실측: 생태 체험학습 가정통신문이 381자로, 준비물·안전·일정 없이 "세부 사항은 추후 안내"로 끝났다.
 * 가정통신문 계약이 발행일·회신·문의처만 보아서 모델과 검토가 갖출 것을 몰랐다. 행사 안내라면 보호자가
 * 그날을 준비하는 데 필요한 것을 계약으로 둔다.
 */
const EVENT_ASKED =
  /체험\s*학습|현장\s*(?:학습|체험)|수련|견학|소풍|캠프|여행|탐방|답사|행사|축제|발표회|운동회|체육\s*대회|입학식|졸업식|field\s*trip|excursion|camp|festival/i;
const EVENT_PARTS = [
  { label: "장소와 대상", en: "place and who takes part", test: /장소|대상|참가\s*(학생|인원)|where|participants?/i, when: EVENT_ASKED },
  {
    // 사용자가 준 시각(출발·도착)만 시각으로 적고 사이 활동은 순서로 쓴다. 검토가 지어낸 시각을 지우므로
    // 시각 개수를 요구하지 않고 하루의 흐름이 있는지만 본다.
    label: "하루 일정 순서(학교 밖으로 가는 행사면 출발·활동·점심·도착. 학교 안 행사면 요청에 적힌 활동만 쓰고, 적지 않았으면 이 항목을 두지 않음)",
    en: "order of the day",
    test: /(출발|모임|집합|depart|meet)[\s\S]{0,400}(점심|중식|활동|관람|체험|lunch|visit)[\s\S]{0,400}(도착|귀교|해산|마침|return|arrive)/i,
    when: EVENT_ASKED,
  },
  { label: "준비물·복장(한 행사를 안내할 때만. 여러 일정을 함께 알리는 글이면 두지 않음)", en: "what to bring and wear", test: /준비물|복장|지참|what\s+to\s+(bring|wear)/i, when: EVENT_ASKED },
  { label: "안전·유의 사항", en: "safety notes", test: /안전|유의|주의|safety/i, when: EVENT_ASKED },
];

/** @type {DocContract[]} */
export const DOC_CONTRACTS = [
  {
    id: "minutes",
    name: "회의록",
    match: /회의록|협의록|회의\s*결과|minutes/i,
    record: true,
    parts: [
      { label: "일시", test: /일시|날짜|일자/ },
      { label: "장소", test: /장소/ },
      { label: "참석자", test: /참석/ },
      { label: "안건별 논의와 결정", test: /결정|합의|결론/ },
      { label: "할 일 표(할 일 | 담당 | 기한)", test: /\|[^\n]*담당[^\n]*\|/ },
      { label: "다음 회의(일시와, 메모에 남은 안건만)", test: /다음\s*회의|차기\s*회의/ },
    ],
  },
  {
    id: "parent-letter",
    name: "가정통신문",
    match: /가정\s*통신|학부모|보호자|parents?\b|newsletter/i,
    signed: true,
    parts: [
      ...EVENT_PARTS,
      { label: "발행일", en: "date of issue", test: DATE_ANY },
      {
        label: "신청·회신 방법",
        en: "how to reply",
        test: /신청|회신|제출|방법|절차|reply|register|sign\s*up/i,
        when: REPLY_ASKED,
        fact: true,
      },
      { label: "문의처", en: "contact details", test: /문의|연락|contact|questions?/i, fact: true },
    ],
  },
  {
    id: "notice",
    name: "안내문",
    match: /안내문|안내\s*글|공지|notice|announcement/i,
    signed: true,
    parts: [
      ...EVENT_PARTS.slice(1),
      { label: "대상", en: "who it is for", test: /대상|학부모|학생|교직원|for\s+(all|students|parents)|who|parents|students/i },
      { label: "일시", en: "date and time", test: DATE_ANY },
      {
        label: "방법·절차",
        en: "what to do",
        test: /방법|절차|신청|준비|how\s+to|steps?/i,
        when: REPLY_ASKED,
        fact: true,
      },
      { label: "문의처", en: "contact details", test: /문의|연락|contact|questions?/i, fact: true },
    ],
  },
  {
    id: "lesson-plan",
    name: "수업 계획안",
    match: /수업안(?!내)|수업\s*(계획|지도안|설계)|교수\s*학습|lesson\s*plan/i,
    reusable: true,
    // 교과 내용이 있어야 하는 문서. 2026-12-11 하루 평가 9번: 생물 다양성 수업 계획안에 개념·실제 예시가 하나도 없어
    // 어느 과목에도 붙일 수 있는 토의 틀이 됐다. 구조만 보던 계약에 내용 항목을 둔다.
    knowledge: true,
    parts: [
      { label: "핵심 개념과 실제 예시", test: /핵심\s*(개념|내용)|주요\s*개념|학습\s*내용|key\s+concepts?/i },
      { label: "발문과 예상 답", test: /발문|예상\s*(답|반응)|guiding\s+questions?|expected\s+answers?/i },
      { label: "학습 목표", test: /목표|objective/i },
      { label: "준비물·자료", test: /준비|자료|material/i },
      // 세 단계 이름이 모두 있어야 한다. 하나만 보던 탓에 '전개' 없이 활동 이름만 늘어선 계획안이 통과했다(2026-12-11 실측).
      { label: "도입·전개·정리 단계와 시간", single: true, test: /도입[\s\S]*전개[\s\S]*정리|warm[- ]?up[\s\S]*wrap[- ]?up/i },
      // '형성 평가' 한 낱말만으로 통과해 평가 기준 수준이 실행마다 빠졌다(2026-12-11 7차 측정). 기준을 본다.
      { label: "평가 방법과 기준", test: /기준|성취\s*수준|루브릭|criteria|rubric/i },
      // 6차에 있던 '예상되는 어려움과 지원'·안전 절이 7차에 빠졌다. 계약에 두어 검토가 빠짐을 짚게 한다.
      { label: "예상되는 어려움과 지원", test: /어려움|오개념|수준별|개별\s*지원|지원\s*방안|differentiat|support/i },
      { label: "안전·유의점", test: /안전|유의|safety|caution/i },
    ],
  },
  {
    id: "report",
    name: "보고서",
    match: /보고서|결과\s*보고|report/i,
    parts: [
      { label: "목적·개요", test: /목적|개요|배경|purpose|overview/i },
      { label: "결과(설문 응답 수를 받았을 때만 비율도 적고, 받지 않았으면 그 줄을 두지 않음)", test: /결과|성과|result/i },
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

// 여러 번 쓰는 자료. 이런 글의 "오늘·내일·다음 주"는 쓰는 날이 아니라 쓰이는 날을 가리킨다.
const REUSABLE_MATERIAL =
  /계획안|지도안|교안|활동지|학습지|워크시트|worksheet|평가지|문제지|시험지|양식|서식|템플릿|template|루브릭|rubric|체크리스트|checklist|설문|퀴즈|quiz|교재|수업\s*자료|대본|원고/i;

/**
 * 여러 번 쓰는 자료인가. 맞으면 상대 날짜 말에 오늘 날짜를 붙이지 않는다
 * (2026-12-11 실측: 수업 계획안 출구표에 "오늘(12월 11일 금요일) 알게 된 점").
 */
export const isReusableMaterial = ({ title = "", request = "" } = {}) => {
  const contract = contractFor({ title, request });
  if (contract) return Boolean(contract.reusable);
  return REUSABLE_MATERIAL.test(String(title || ""));
};

/** 기록으로 남는 문서인가(회의록). 날짜를 해까지 한 꼴로 적는다. */
export const isDatedRecord = ({ title = "", request = "" } = {}) => Boolean(contractFor({ title, request })?.record);

/** 요청과 제목으로 계약을 고른다. 없으면 null(일반 문서). */
export const contractFor = ({ title = "", request = "" } = {}) => {
  const head = String(title || "");
  return (
    DOC_CONTRACTS.find((row) => row.match.test(head) && fitsDocKind(row, { title, request })) ||
    DOC_CONTRACTS.find((row) => row.match.test(String(request || "")) && fitsDocKind(row, { title, request })) ||
    null
  );
};

const squash = (text) => String(text || "").replace(/\s+/g, "");
// "별무리 고등학교장"·"별무리학교"처럼 적는 꼴이 달라도 같은 학교로 본다.
const schoolStem = (school) => {
  const stem = squash(school).replace(/(?:(?:초등|중|고등|대안|국제|외국어|과학|예술|특수)?학교|학원|academy|school)$/i, "");
  return stem.length >= 2 ? stem : squash(school);
};

// 학교 이름을 몰라 모델이 서명 자리에 둔 말: "The School", "School Office", "○○학교".
const SENDER_PLACEHOLDER = /^(?:the\s+)?(?:school|school\s+office|school\s+administration|administration|principal)\.?$|^[○◯OＯ*]{2,}\s*(?:초등|중|고등)?학교$/i;

const CLOSING = /^(?:sincerely|yours sincerely|sincerely yours|best regards|kind regards|warm regards|regards|best|respectfully|with thanks|thank you)[,.!]?$/im;

/**
 * 영어 편지의 맺음말. 서명 앞에 "Sincerely,"가 없으면 붙일 말을 준다(한국어 글이나 이미 있으면 "").
 * 실행마다 "Sincerely,"가 들어갔다 빠졌다 했다(2026-12-11 7~9차 측정: 영어 공지).
 */
const englishClosing = (body) => {
  const text = String(body || "");
  if (!text.trim() || !writtenIn(text, "en")) return "";
  const last = text.trimEnd().split("\n").pop().trim();
  return CLOSING.test(last) ? "" : "Sincerely,\n";
};

/** 서명한 영어 편지의 마지막 줄이 학교 이름이고 그 앞에 맺음말이 없으면 "Sincerely,"를 넣는다. */
const closeEnglishLetter = (body, school, signed) => {
  if (!signed) return body;
  const lines = body.trimEnd().split("\n");
  if (lines.length < 2 || !squash(lines[lines.length - 1]).includes(schoolStem(school))) return body;
  const head = lines.slice(0, -1).join("\n").trimEnd();
  const closing = englishClosing(head);
  return closing ? `${head}\n\n${closing}${lines[lines.length - 1].trim()}` : body;
};

/**
 * 받는 사람에게 나가는 글(가정통신문·안내문·문자)에 보낸 학교를 코드가 남긴다.
 * 짧은 요청은 항목 검토를 건너뛰어 발신이 통째로 빠졌다(2026-12-11 5차 측정: 3줄 문자·영어 공지).
 * - 답으로 바로 주는 짧은 문자(inline)는 줄 수를 늘리지 않게 앞에 "[학교] "를 붙인다(문자 관례).
 * - 문서 초안은 끝에 학교 이름 줄을 붙인다.
 * 서명하지 않는 문서(회의록·수업 계획안)거나 학교 이름이 이미 있으면 그대로 둔다.
 * @param {{ text: string, title?: string, request?: string, schoolName?: string, inline?: boolean }} params
 */
/**
 * 기록(회의록)에 일시 줄이 없으면 요청이 말한 회의 날로 넣는다("오늘 협의회 메모야" → 일시: 2026년 12월 12일(토)).
 * 회의록 계약의 첫 항목인데 저가 모델이 '오늘'을 옮기지 못하고 줄째 뺐다(2026-12-12 실측).
 * 요청이 회의 날을 말하지 않았으면 지어내지 않는다.
 */
export const withMeetingDate = ({ text, title = "", request = "", now = new Date(), zone = undefined }) => {
  const body = String(text || "");
  if (!isDatedRecord({ title })) return body;
  const date = meetingDateLabel(request, now, zone);
  if (!date) return body;
  // 일시 줄이 있는데 값이 비었거나 '정보 없음·미정'이면 그 값만 채운다.
  const DATE_LINE = /^([ \t]*(?:[-*][ \t]*)?(?:\*\*)?[ \t]*(?:일시|날짜|일자|회의[ \t]*일)[ \t]*(?:[:：][ \t]*(?:\*\*)?|(?:\*\*)?[ \t]*[:：]))[ \t]*(.*)$/m;
  const found = body.match(DATE_LINE);
  if (found) {
    if (!/^(?:|-|—|정보\s*없음|미정|미기재|없음|\(?\s*(?:미정|날짜)\s*\)?|\[[^\]]*\])\.?$/.test(found[2].trim())) return body;
    return body.replace(DATE_LINE, (_m, head) => `${head} ${date}`);
  }
  const lines = body.split("\n");
  const at = lines.findIndex((line) => /^\s*(?:[-*]\s*)?(?:\*\*)?\s*참석/.test(line));
  if (at >= 0) {
    const bullet = (lines[at].match(/^\s*[-*]\s*/) || [""])[0];
    const bold = /^\s*(?:[-*]\s*)?\*\*/.test(lines[at]);
    lines.splice(at, 0, `${bullet}${bold ? "**일시:**" : "일시:"} ${date}`);
    return lines.join("\n");
  }
  const head = lines.findIndex((line) => /^#\s/.test(line));
  lines.splice(head + 1, 0, ...(head >= 0 ? ["", `- **일시:** ${date}`] : [`- **일시:** ${date}`, ""]));
  return lines.join("\n");
};

/**
 * 기록(회의록)에서 사용자가 자신을 '나'·'저'로 적은 자리에 사용자 이름을 넣는다: 참석 줄, 표의 담당 칸, "내가 …" 문장.
 * 회의록은 나중에 다른 사람이 읽어 '나'가 누구인지 모른다. 턴 앞 안내만으로는 저가 모델이 메모의 "참석 나"를
 * 그대로 옮겼다(2026-12-12 하루 평가 회의록, 여러 번).
 */
const SELF_ITEM = /^(?:나|저|본인|나\s*\(본인\))$/;
const ATTEND_LINE = /^([ \t]*(?:[-*][ \t]*)?(?:\*\*)?[ \t]*참석(?:자|인원)?[ \t]*(?:[:：][ \t]*(?:\*\*)?|(?:\*\*)?[ \t]*[:：]))(.*)$/;
export const withSelfName = ({ text, title = "", request = "", name = "", student = false }) => {
  const body = String(text || "");
  const who = String(name || "").trim();
  if (!who || !isDatedRecord({ title }) || !/(^|[\s,·/(:])(나|내가|제가|저)(?=$|[\s,·/)])/.test(String(request || ""))) return body;
  const subject = `${who} ${student ? "학생" : "선생님"}`;
  const swapItems = (value) =>
    value.replace(/([^,·/、]+)/g, (item) => (SELF_ITEM.test(item.trim()) ? item.replace(item.trim(), who) : item));
  let ownerAt = -1;
  return body
    .split("\n")
    .map((line) => {
      const attend = line.match(ATTEND_LINE);
      if (attend) return `${attend[1]}${swapItems(attend[2])}`;
      if (/^\s*\|/.test(line)) {
        const cells = line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|");
        const header = cells.findIndex((cell) => /담당/.test(cell));
        if (header >= 0) ownerAt = header;
        if (header >= 0 || ownerAt < 0 || cells.every((cell) => /^\s*:?-{2,}:?\s*$/.test(cell))) return line;
        if (ownerAt >= cells.length) return line;
        const swapped = swapItems(cells[ownerAt]);
        if (swapped === cells[ownerAt]) return line;
        cells[ownerAt] = swapped;
        return `| ${cells.map((cell) => cell.trim()).join(" | ")} |`;
      }
      ownerAt = -1;
      // "내가 개별 연락하기로 함" → "조은길 선생님이 개별 연락하기로 함"
      return line.replace(/(^|[\s(:])(내가|제가)(?=\s)/g, (_m, lead) => `${lead}${subject}이`); // 조사 고정: 선생님·학생
    })
    .join("\n");
};

const BLANK = "○○";
export const SCHOOL_LEFT_BLANK = "(학교 이름)"; // 교사가 비워 달라고 한 자리. 이 표시가 있으면 이름을 채우지 않는다
const schoolBlanks = () => Object.keys(SCHOOL_KIND_EN).flatMap((kind) => [`${BLANK}${kind}`, `${BLANK}${kind.slice(-2)}`]);
/** 문서 안 「○○학교장」을 이 학교 이름으로. 사용자가 그렇게 적어 준 글이면 둔다(2026-12-26 tc-draft-letter: 공문 발신이 「○○학교장」). */
const fillSchoolBlank = (text, request, school) =>
  schoolBlanks().reduce((out, blank) => (String(request || "").includes(blank) ? out : out.split(blank).join(school)), text);

export const withSender = ({ text, title = "", request = "", schoolName = "", inline = false }) => {
  const school = String(schoolName || "").trim();
  if (!String(text || "").trim() || !school || String(text).includes(SCHOOL_LEFT_BLANK)) return String(text || "");
  const body = fillSchoolBlank(String(text), request, school);
  if (squash(body).includes(schoolStem(school))) return closeEnglishLetter(body, school, contractFor({ title, request })?.signed && !inline);
  // 서명 자리의 대신 말은 학교 이름으로 바꾼다(2026-12-11 6차 측정: 영어 공지 서명이 "The School").
  const lines = body.trimEnd().split("\n");
  if (SENDER_PLACEHOLDER.test(lines[lines.length - 1].trim())) {
    const head = lines.slice(0, -1).join("\n").trimEnd();
    const closing = englishClosing(head);
    if (!closing) {
      lines[lines.length - 1] = school;
      return lines.join("\n");
    }
    return `${head}\n\n${closing}${school}`;
  }
  if (!contractFor({ title, request })?.signed) return body;
  if (inline) return body.startsWith("[") ? body : `[${school}] ${body.trimStart()}`;
  return `${body.trimEnd()}\n\n${englishClosing(body)}${school}`;
};

// 학교 이름 앞의 관리용 낱말: 「시험용 햇살중학교」의 「시험용」.
const ADMIN_PREFIX = /^(?:시험용|테스트용?|연습용|샘플|test)\s*/i;
const SCHOOL_KIND_EN = { 초등학교: "Elementary School", 중학교: "Middle School", 고등학교: "High School" };
// 한글 첫 자음이 로마자로 시작할 법한 글자(ㄱ→G·K …, ㅇ은 모음). 지어 적은 영어 이름이 이 학교 것인지 가리는 데만 쓴다.
const INITIAL_LATIN = ["GK", "GK", "N", "DT", "DT", "RL", "M", "BP", "BP", "S", "S", "AEIOUYW", "JC", "J", "C", "K", "T", "P", "H"];
const latinInitials = (hangul) => {
  const code = String(hangul || "").charCodeAt(0) - 0xac00;
  if (!(code >= 0 && code < 11172)) return "";
  return INITIAL_LATIN[Math.floor(code / 588)] || "";
};
const escapeRe = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * 문서 안 학교 이름을 화면 이름 그대로 맞춘다. 공식 영문명이 없는데 영어 문서에 「햇살중학교 (Haetsal Middle School)」,
 * 「Test Haetsal Middle School」처럼 지어 적고, 답은 "화면 이름 그대로 썼다"고 말했다(#777 재검증).
 * 검토 지침(<names>)만으로는 지켜지지 않아 코드가 마지막에 바꾼다:
 * ① 관리용 낱말을 뺀 이름(햇살중학교) ② 한국어 이름 뒤 괄호 속 영어 이름 ③ 영어 문서에서 학교 종류가 같은
 * 영어 이름(… Middle School). 다른 학교 이름은 건드리지 않도록 ③은 문서가 영어이고 한국어 이름의 줄기(햇살)를
 * 로마자로 옮겼을 법한 낱말 하나 이상이 붙은 경우만 바꾼다.
 */
export const pinSchoolName = (text, schoolName = "") => {
  const body = String(text || "");
  const school = String(schoolName || "").trim();
  if (!body || !school || !/[가-힣]/.test(school)) return body;
  const bare = school.replace(ADMIN_PREFIX, "").trim();
  const names = [...new Set([school, bare].filter((name) => name.length >= 3))].map(escapeRe);
  let out = body;
  // ② 괄호 속 영어 병기를 걷는다: 「햇살중학교 (Haetsal Middle School)」 → 「시험용 햇살중학교」.
  out = out.replace(new RegExp(`(?:${names.join("|")})\\s*\\([A-Za-z][A-Za-z .'&-]{2,60}\\)`, "g"), school);
  // ① 관리용 낱말이 빠진 이름을 화면 이름으로. 이미 화면 이름인 곳은 그대로 둔다.
  if (bare && bare !== school) {
    out = out.replace(new RegExp(`(?<![가-힣])(?<!${escapeRe(school.slice(0, school.length - bare.length).trim())}\\s?)${escapeRe(bare)}`, "g"), school);
  }
  // ③ 영어 문서에서 지어 적은 영어 이름.
  const kind = Object.keys(SCHOOL_KIND_EN).find((k) => bare.endsWith(k));
  const english = (out.match(/[A-Za-z]{2,}/g) || []).length > (out.match(/[가-힣]+/g) || []).length;
  if (kind && english) {
    const en = SCHOOL_KIND_EN[kind];
    const initials = latinInitials(bare.slice(0, bare.length - kind.length));
    out = out.replace(
      new RegExp(`(?:\\b(?:The\\s+)?(?:Test|Sample|Demo)\\s+)?\\b([A-Z])[a-z]+(?:[\\s-][A-Z][a-z]+)?\\s+${en}\\b`, "g"),
      (hit, first) =>
        /^(?:The\s+)?(?:Our|This|Your|A|Each|Every|Korean|Public|Private|Local)\b/.test(hit) || !initials.includes(first) ? hit : school
    );
  }
  return out.split(`${school} ${school}장`).join(`${school}장`); // 서명에 이름이 두 번 겹친 것(2026-12-27 work5 tw-attendance)
};

/**
 * 문서·초안의 언어. 말로 정한 언어("영어로 써 줘")가 먼저고, 없으면 문장의 언어(core/answerLanguage.js)다.
 * 문장만으로 알 수 없으면 한국어. 초안·검토가 이 언어를 따른다(2026-12-11 실측: 영어 공지 요청이 검토에서 한국어로 바뀜).
 * 답(채팅)의 언어는 이것과 다르다: 화면 이름·화면 언어까지 보는 agent/turnLanguage.js가 정한다(#777 #2735).
 */
export const requestLanguage = (text) => {
  const value = String(text || "");
  // 말로 정한 언어가 먼저다: "영어로 써 줘"는 한국어 요청이지만 결과물은 영어다.
  if (/(?:영어|영문)(?:으)?로(?!\s+(?:말하기|대화|발표|소통|(?:(?!있는|없는|맞는)\p{L})+(?:는|던)(?!\p{L})))|in english|english version/iu.test(value)) return "en";
  if (/한국어로|한글로|국문으로|in korean|korean version/i.test(value)) return "ko";
  return sentenceLanguage(value) === "en" ? "en" : "ko";
};

/** 글자 가운데 한글 비율(라틴 글자와 견줘). 글자가 없으면 null. */
export const hangulShare = (text) => {
  const value = String(text || "");
  const hangul = (value.match(/[가-힣]/g) || []).length;
  const latin = (value.match(/[A-Za-z]/g) || []).length;
  return hangul + latin ? hangul / (hangul + latin) : null;
};

/**
 * 글이 정한 언어로 쓰였는가. 영어 글에 학교 이름 같은 한글이 섞일 수 있어 한글이 절반을 넘을 때만 한국어로 본다.
 * 글자가 없으면 맞는 것으로 본다.
 */
export const writtenIn = (text, language) => {
  const share = hangulShare(text);
  if (share === null) return true;
  return language === "en" ? share < 0.5 : share >= 0.5;
};

/**
 * 결과물의 꼴을 짧게 정한 요청인가(문자 한 줄, 3줄로, 짧게, short notice).
 * 이때는 종류별 항목을 채우라고 하지 않는다. '담임에게 문자로 신청' 같은 방법 설명, '문의처는 한 줄로'처럼 한 부분을 두고 한 말은 짧은 요청이 아니다.
 */
const BRIEF_ASK =
  /(한|두|세|네|다섯|[1-5])\s*줄(?!로|\s*에\s|을?\s*(꼭\s*)?(넣|추가))|(?<!(?<!글|답|내용|전체|문|문자|공지|안내|분량|길이|이번에|이건)[은는]\s+((?!을|를|글|문구|문자|안내|공지)[^.!?\n])*|(?:맨\s?(?:위|아래|앞|뒤|끝)|마지막)에[는도]?\s[^.!?\n]*)((한|두|세|네|다섯|[1-5])\s*줄로|짧게|간단히|간략)|(?<!(?:맨\s?(?:위|아래|앞|뒤|끝)|마지막)에[는도]?\s[^.!?\n]*)(짧은|간단한|문자\s*(한|용|로\s*보낼)|(카톡|메시지)\s*(용|로\s*보낼))|\bshort\b|\bbrief\b|one[- ]line|text message|\bsms\b/i;
export const isBriefRequest = (request) => BRIEF_ASK.test(String(request || ""));

/**
 * 계약에서 빠진 항목. 사실(학교 이름)이 있으면 발신 학교도 본다.
 * 사실 항목(fact)도 함께 돌려준다. 나눠 쓰려면 docSpec을 쓴다.
 * @param {DocContract|null} contract
 * @param {string} content
 * @param {{ schoolName?: string, request?: string }} [facts]
 */
export const missingParts = (contract, content, facts = {}) => {
  const spec = docSpec({ contract, content, request: facts.request, schoolName: facts.schoolName, brief: false });
  return [...spec.missing, ...spec.ask];
};

// 한 차시 길이. 요청이 정하지 않으면 학교급으로 정한다(초 40분, 중 45분, 고 50분).
const PERIOD_BY_LEVEL = [
  [/초등학교|초교/, 40],
  [/중학교|중학|중등/, 45],
  [/고등학교|고교|고등/, 50],
];
// 단계 이름 뒤 같은 줄 40자 안의 첫 'N분'. 표 한 줄에도, "도입 5분, 전개 30분, 정리 10분" 한 줄에도 맞는다.
// 단계 이름 바로 뒤 번호(전개 1, 전개 활동 2)는 단계를 가르는 이름으로 따로 잡는다.
const STAGE_TIME =
  /(도입|전개|정리|warm[- ]?up|wrap[- ]?up)(?:\s*(?:활동|단계)?\s*(\d{1,2})(?![\d\s]*(?:분|min)))?[^\n]{0,40}?(\d{1,3})\s*(?:분|min(?:ute)?s?\b)/gi;

const stageName = (word) => (/도입|warm/i.test(word) ? "intro" : /전개/.test(word) ? "body" : "close");

/**
 * 문서에 적힌 수업 단계와 시간. 같은 단계(도입, 전개 1, 정리…)는 처음 적힌 곳만 센다.
 * 계획안은 보통 표 한 번, 단계별 설명 제목 한 번으로 같은 시간을 두 번 적는다. 둘 다 세면 45분 수업이
 * 90분으로 읽혀 검토가 멀쩡한 시간을 고쳤다(2026-12-12 9번 고치기 요청: 정리 7→17분, 전개 1·2가 줄어듦).
 * @returns {{ key: string, name: "intro"|"body"|"close", minutes: number }[]}
 */
export const stageTimes = (content) => {
  const seen = new Map();
  for (const m of String(content || "").matchAll(STAGE_TIME)) {
    const name = stageName(m[1]);
    const key = `${name}${m[2] ? Number(m[2]) : ""}`;
    if (!seen.has(key)) seen.set(key, { key, name, minutes: Number(m[3]) });
  }
  return [...seen.values()];
};

/** 사람이 읽는 단계 이름(도입, 전개 1, 정리). */
export const stageLabel = (key) => {
  const m = String(key || "").match(/^(intro|body|close)(\d*)$/);
  if (!m) return String(key || "");
  const word = m[1] === "intro" ? "도입" : m[1] === "body" ? "전개" : "정리";
  return m[2] ? `${word} ${m[2]}` : word;
};

/** 요청(적은 시간, 없으면 도입·전개·정리의 합)이나 학교 이름에서 한 차시가 몇 분인지 읽는다. 모르거나 차시마다 따로 적었으면 null. 합 50분을 중학교라고 45분으로 깎았다(2026-12-28 #2847 47묶음). */
export const periodMinutes = ({ request = "", schoolName = "" } = {}) => {
  const asked = String(request || "").match(/(\d{2,3})\s*분\s*(?:수업|차시|짜리|동안)|(?:수업|차시)\s*(?:시간)?\s*(\d{2,3})\s*분/);
  if (asked) return Number(asked[1] || asked[2]);
  const given = stageTimes(request);
  if (new Set(given.map((one) => one.name)).size === 3) return request.split("도입").length > 2 ? null : given.reduce((sum, one) => sum + one.minutes, 0);
  return PERIOD_BY_LEVEL.find(([re]) => re.test(String(schoolName || "")))?.[1] ?? null;
};

/**
 * 수업 계획안 단계 시간의 합이 한 차시와 맞는가. 단계 줄(도입·전개·정리)마다 첫 'N분'을 더한다.
 * 전개 한 줄이 아래 전개 줄들의 합과 같으면(전개 30분 → 전개1 15분·전개2 15분) 큰 줄 하나만 센다.
 * 세 단계를 다 찾지 못하거나 차시 길이를 모르면 판단하지 않는다(null).
 * @returns {{ sum: number, total: number } | null} 맞지 않을 때만 값
 */
export const lessonTimingGap = (content, facts = {}) => {
  const total = periodMinutes(facts);
  if (!total) return null;
  const rows = stageTimes(content);
  const names = new Set(rows.map((r) => r.name));
  if (!["intro", "body", "close"].every((n) => names.has(n))) return null;
  const all = rows.reduce((acc, r) => acc + r.minutes, 0);
  const bodies = rows.filter((r) => r.name === "body");
  const sums = new Set([all]);
  for (const b of bodies) {
    const others = bodies.filter((x) => x !== b).reduce((acc, r) => acc + r.minutes, 0);
    if (others > 0 && others === b.minutes) sums.add(all - others);
  }
  if (sums.has(total)) return null;
  return { sum: [...sums].sort((a, b) => Math.abs(a - total) - Math.abs(b - total))[0], total };
};

// 내용 대신 남긴 빈칸 표시. "○○ 장소에서 △△를 관찰했다" 같은 예상 답은 어느 수업에도 붙는 틀이다.
const SLOT = /[○◯]{2,}|[△▲]{2,}|[□■]{2,}/;

/** 본문에 남은 빈칸 표시가 든 줄(최대 5개). 교과 내용 문서에서만 쓴다. */
export const placeholderLines = (content) =>
  String(content || "")
    .split(/\n+/)
    .filter((line) => SLOT.test(line))
    .map((line) => line.replace(/^[\s>*\-|]+/, "").replace(/\s+/g, " ").trim().slice(0, 160))
    .filter(Boolean)
    .slice(0, 5);

/**
 * 지난 수업 기록을 받아 놓고 초안이 그 기록을 쓰지 않았는가.
 * 2026-12-11 하루 평가 9번: 기록 10건(화단, 운동장 가장자리 식물, 연못 주변 곤충, 뒷산 낙엽층 분해자)을 건넸는데
 * 계획안은 "관찰한 생물과 장소" 같은 일반론만 썼다. 기록마다 그 기록에만 있는 낱말이 본문에 나오는지 센다.
 * 두 기록(기록이 하나면 하나) 미만이 쓰였으면 기록 줄을 돌려준다. 다 쓰였으면 빈 배열.
 * 같은 날 재측정: '식물·곤충·분해자'처럼 교과 일반론에도 나오는 말 하나로 쓰였다고 셌다.
 * 생물 무리 이름은 빼고, 기록 낱말이 둘 이상이면 둘 이상 나와야 그 기록을 쓴 것으로 본다.
 */
const RECORD_STOP = new Set(
  "식물 동물 곤충 나무 생산자 소비자 분해자 미생물 관찰 학생 기록 보고서 생물 생태계 정리 내용 학교 주변 수행평가 활동 결과 발표 조사 모습 사진 부분 관계 환경 서식 사례 자료 제출 작성 설명 함께 다양 통해 대한 위해 있는 있음 했음 하는 잘함 우수 성실 꼼꼼 정확 구체 적극 참여 이해 탐구 과정 내용을 한학생".split(" ")
);
const JOSA_TAIL = /(에서|으로|에게|까지|부터|처럼|하고|했다|하며|하여|이며|이고|은|는|이|가|을|를|의|에|와|과|도|로|함)$/;
export const recordWords = (line) =>
  [...new Set((String(line || "").replace(/^-\s*\([^)]*\)\s*/, "").match(/[가-힣]{2,}/g) || [])
    .map((word) => (word.length > 2 ? word.replace(JOSA_TAIL, "") : word))
    .filter((word) => word.length >= 2 && !RECORD_STOP.has(word)))];

/** 기록들에 나온 고유 낱말(장소·대상). 문서에 그대로 쓰라고 건넬 때 쓴다. */
export const recordKeywords = (records = [], limit = 12) =>
  [...new Set((records || []).flatMap((line) => recordWords(line)))].slice(0, limit);

export const unusedRecords = (content, records = []) => {
  const lines = (records || []).filter(Boolean);
  if (!lines.length) return [];
  const text = String(content || "");
  const used = lines.filter((line) => {
    const words = recordWords(line);
    return words.length > 0 && words.filter((word) => text.includes(word)).length >= Math.min(2, words.length);
  }).length;
  return used >= Math.min(2, lines.length) ? [] : lines.slice(0, 10);
};

/**
 * 초안 하나의 사양. 검토 지시와 답 끝의 질문이 같은 판단을 쓴다.
 * - missing: 요청·자료로 채울 수 있는데 빠진 구조 항목(검토가 채운다)
 * - ask: 사용자만 아는 사실이 필요한 항목(본문에 자리표시를 넣지 않고 사용자에게 묻는다)
 * - signed: 발행일·발신 학교를 쓰는 문서인가(회의록·수업 계획안에는 쓰지 않는다)
 * @param {{ contract?: DocContract|null, title?: string, request?: string, content?: string, schoolName?: string, brief?: boolean }} params
 */
export const docSpec = ({ contract, title = "", request = "", content = "", schoolName = "", brief } = {}) => {
  const chosen = contract === undefined ? contractFor({ title, request }) : contract;
  const language = requestLanguage(request);
  const isBrief = brief ?? isBriefRequest(request);
  const empty = { contract: chosen, language, brief: isBrief, signed: false, missing: [], ask: [] };
  if (!chosen || isBrief) return empty;
  const text = String(content || "");
  const ask = String(request || "");
  const label = (part) => (language === "en" && part.en ? part.en : part.label);
  const due = chosen.parts.filter((part) => !(part.single && lessonsIn(text).size > 1) && (!part.when || part.when.test(ask) || part.when.test(String(title || ""))));
  const absent = due.filter((part) => !part.test.test(text));
  const missing = absent.filter((part) => !part.fact).map(label);
  const school = String(schoolName || "").trim();
  if (chosen.signed && school && !text.includes(school)) {
    missing.push(language === "en" ? `sender school name (${school})` : `발신 학교 이름(${school})`);
  }
  return {
    ...empty,
    signed: Boolean(chosen.signed),
    missing: [...new Set(missing)],
    ask: [...new Set(absent.filter((part) => part.fact).map(label))],
    // 답(채팅)은 사용자가 쓴 말로 묻는다. 문서가 영어여도 한국어 요청의 답 끝에 영어 문장이 붙었다(#777).
    askKo: [...new Set(absent.filter((part) => part.fact).map((part) => part.label))],
  };
};

/**
 * 영어 문서에서 학교·학년을 어떻게 적을지 코드가 정한다. 같은 「2학년 과학」을 문서마다 Grade 2 / Grade 8로,
 * 「시험용 햇살중학교」를 Haetsal / Test Haetsal Middle School로 지어 적었다(#777). 학교에 공식 영문명이 없으니
 * 한국어 이름을 그대로 쓰고, 학년은 한국 학교 학년 숫자 그대로 Grade N으로 쓴다.
 * @returns {string[]} 검토에 넘길 줄. 영어 문서가 아니면 빈 배열.
 */
export const englishNameLines = ({ language, schoolName = "", request = "", title = "", content = "" } = {}) => {
  if (language !== "en") return [];
  const lines = [];
  const school = String(schoolName || "").trim();
  if (school && /[가-힣]/.test(school)) {
    lines.push(
      `학교 이름: 공식 영문명이 없습니다. 영어 문서에도 「${school}」${particle(school, "을/를")} 그대로 쓰고, 영어로 옮긴 이름(괄호 병기 포함)이나 '시험용' 같은 관리용 낱말의 번역(Test 등)을 쓰지 않습니다. 본문에 다른 표기가 있으면 이 이름으로 바꿉니다.`
    );
  }
  const grades = [...new Set([...`${request}\n${title}`.matchAll(/(\d{1,2})\s*학년/g)].map((m) => Number(m[1])))];
  if (grades.length) {
    lines.push(
      `학년: 한국 학교 학년 숫자 그대로 ${grades.map((g) => `${g}학년 → Grade ${g}`).join(", ")}로 씁니다. 미국식 학년(예: 중학교 2학년 → Grade 8)으로 바꾸지 않고, 문서 안에서 한 가지로만 씁니다.`
    );
  } else if (/Grade\s*\d/i.test(String(content || ""))) {
    lines.push("학년: 문서 안에서 같은 학년을 한 가지 표기로만 씁니다.");
  }
  return lines;
};

/**
 * 문서에 섞여 들어간 AI용 지시. 2026-12-11 하루 평가 9번: 수업 계획안 유의점에 "관찰 결과에 없는 내용을 사실처럼
 * 단정하지 않고", "특정 생물·장소의 상태를 추측하지 않도록" 같은 모델 규칙이 수업 내용인 것처럼 들어갔다.
 * 낱말로 찾아 검토자에게 지우라고 넘긴다.
 * 2026-12-12 재측정: 좁은 낱말 목록을 비켜 "기록에 없는 관계는 단정하지 않습니다", "제공된 지난 수업 기록에는",
 * "특정 요인이 확인되었다고 가정하지 말고"처럼 글쓴이(AI)가 자기 근거·조심성을 설명하는 말이 계속 샜다.
 * 낱말 하나하나가 아니라 '글쓴이 목소리'의 표지(제공된 자료, 단정·가정·추측 금지, 기록에 없는)를 후보로 잡고,
 * 지울지는 검토가 원칙(독자는 교사·학생)으로 가린다. 학생 지도 문장이 후보에 들어도 검토가 남긴다.
 */
const LEAK_RE = new RegExp(
  [
    "사실처럼\\s*(?:단정|덧붙|\\S{1,4}지\\s*않)",
    "단정(?:하지|할\\s*수)\\s*(?:않|말|없)",
    "(?:추측|가정)하지\\s*(?:않|말)",
    "지어내지\\s*않",
    "도구\\s*결과",
    "제공된\\s*(?:지난\\s*)?(?:자료|기록|관찰|정보|수업|사례)",
    "(?:자료|기록|사례)에\\s*(?:없는|나오지\\s*않은|적히지\\s*않은)",
    "확인되지\\s*않은\\s*(?:내용|사실)을?\\s*(?:쓰|적|넣)지",
  ].join("|")
);

export const instructionLeaks = (content) =>
  String(content || "")
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[.!?。]|다\.)\s+/))
    .map((part) => part.replace(/^[\s>*\-\d.|]+/, "").trim())
    .filter((part) => part && LEAK_RE.test(part))
    .slice(0, 8);

// "메모를 회의록으로 정리해 줘"처럼 글을 문서 꼴로 옮기는 말도 쓰기다(2026-12-12 실측에서 계약이 빠졌다).
const WRITE_ASK = /(써|쓰|작성|만들|짜\s*줘|짜\s*주|준비해|(으로|로)\s*(정리|옮겨|바꿔)|draft|write|make|create|plan|turn\s+(this|these|it)\s+into)/i;

/**
 * 쓰기 전에 계약을 알린다. 빠진 항목을 검토가 나중에 채우는 것보다 처음부터 갖춰 쓰는 편이 저가 모델에게 낫다.
 * 교과 내용 문서면 내용을 구체적으로 쓰라고, 학교 사실만 도구에 근거하라고 범위를 나눈다.
 */
export const docNote = (message, now = new Date(), zone = undefined) => {
  const text = String(message || "");
  if (!WRITE_ASK.test(text) || isBriefRequest(text)) return "";
  const contract = contractFor({ request: text });
  if (!contract) return "";
  const parts = contract.parts.filter((part) => !part.fact && (!part.when || part.when.test(text))).map((part) => part.label);
  const lines = [`이번 요청은 ${contract.name}입니다. 사용자가 형식을 정하지 않았으면 다음을 갖춰 씁니다: ${parts.join(", ")}.`];
  // 발행일은 코드가 정한다: 쓰는 날(오늘). 주말이어도 옮기지 않는다(#728).
  if (contract.signed) lines.push(`발행일은 ${issueDateLabel(now, zone)}${particle(issueDateLabel(now, zone), "으로/로")} 씁니다.`);
  if (contract.parts.some((part) => part.when === EVENT_ASKED) && EVENT_ASKED.test(text)) {
    lines.push("행사 안내는 보호자가 그날을 준비할 수 있게 씁니다. 사용자가 주지 않은 시각·비용·연락처는 지어내지 않습니다. 「별도 준비물은 없습니다」처럼 없다고 정하는 말도 지어낸 것입니다.");
  }
  // 기록 문서는 받은 메모를 옮기는 일이다. 저가 모델이 메모의 맡은 일(버스 예약) 하나를 할 일 표에서 빠뜨렸다(2026-12-12 실측).
  if (contract.record) {
    // 회의 날은 요청의 '오늘'에서 코드가 정한다. 모델이 일시를 빼거나 '정보 없음'으로 적었다(2026-12-12 실측).
    const day = meetingDateLabel(text, now, zone);
    if (day) lines.push(`회의 일시는 ${day}입니다(요청의 '${(text.match(/오늘|어제|그저께|그제/) || ["오늘"])[0]}').`);
    lines.push("기록 문서는 사용자가 준 메모를 옮기는 글입니다. 메모의 결정과 맡은 일은 하나도 빼지 않고, 맡은 사람이 있는 일은 모두 할 일 표에 넣습니다(기한이 없으면 '미정'). 「15일까지」처럼 달 없이 적은 기한은 회의 날 뒤에 처음 오는 그 날로 달까지 적습니다. 메모에 없는 장소·시각은 지어내지 않습니다. 「예산 30」처럼 단위가 빠진 돈은 「30만 원(메모: 30)」처럼 뜻이 통하게 쓰고 답에서 확인을 부탁합니다.");
  }
  if (contract.knowledge) {
    lines.push(
      "교과 내용은 일반 틀로 두지 말고 실제 개념·예시·자료·발문과 예상 답을 구체적으로 쓰세요(교과 지식은 써도 됩니다. 학교의 날짜·사람·숫자 기록만 도구 결과에 근거합니다). 문서는 교사와 학생이 읽는 글입니다. '제공된 기록에는', '기록에 없는 관계는 단정하지 않습니다'처럼 당신이 자료를 다루는 방식이나 조심할 점은 문서에 쓰지 마세요."
    );
    lines.push(`${KNOWLEDGE_RULE} 이름·연도·수치가 중심인 주제이고 web_search 도구가 있으면 쓰기 전에 한 번 찾아 맞춥니다. 「(교과서 확인)」으로 둔 곳은 답에서 알립니다.`);
  }
  return lines.join(" ");
};
