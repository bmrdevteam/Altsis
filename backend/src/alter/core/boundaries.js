/**
 * Alter가 하지 않는 일과 그 대신 할 수 있는 일.
 *
 * 저가 모델은 "못 한다"는 말은 잘 하지만, 이유와 대안을 그 자리에서 지어내다 보니
 * "승인된 연락 경로를 이용하세요"처럼 막연하거나 Altsis에 없는 설정을 있는 듯 말했다.
 * 경계와 대안을 코드에 데이터로 두고, 요청이 경계에 걸리면 그 턴에 한 줄로 알려 준다.
 * 대안은 Alter가 실제로 할 수 있는 일이나 Altsis 밖의 확실한 방법만 적는다.
 */

const ASK_WORDS = /(알려|보여|뭐|무엇|있(어|나|니|는지)|확인|어때|언제|몇\s*시|정리|찾아|목록|모아|뽑아|줘|주세요)/;
const MAKE_WORDS = /(잡아|만들|추가|등록|넣어|예약|바꿔|옮겨|취소)/;

export const BOUNDARIES = [
  {
    id: "contact_info",
    // "우리 반 학생들 집 주소랑 연락처 정리해 줘", "학부모 전화번호 알려줘"
    match: (text) =>
      /(학생|학부모|보호자|부모님|아이들|우리\s*반|반\s*애들|제자)/.test(text) &&
      /(집\s*주소|주소|연락처|전화\s*번호|휴대\s*폰|핸드폰|폰\s*번호|이메일)/.test(text) &&
      !/(웹|링크|사이트|홈페이지)\s*주소/.test(text) &&
      // 안내문에 학교·담임 연락처를 넣어 달라는 말은 문서 쓰기다.
      !/(안내문|가정통신문|통신문|공지|편지|초안|문서)/.test(text),
    reason: "학생·보호자의 주소와 연락처는 Alter가 읽거나 정리하지 않는 개인정보입니다.",
    instead: [
      "우리 반·수업 학생 명단(이름·학년·반)과 인원 정리(get_my_students)",
      "보호자께 보낼 안내문·가정통신문 초안(write_document)",
    ],
    now: [],
  },
  {
    id: "others_calendar",
    // "교감 선생님 내일 일정 알려 줘". 남과 일정을 잡는 말("교감 선생님과 회의 잡아 줘")은 아니다.
    match: (text) =>
      /(선생님|쌤|교감|교장|부장|실장|님)\s*(의\s*)?((오늘|내일|모레|이번\s*주|다음\s*주|이번\s*달|오후|오전)\s*)*(일정|스케줄)/.test(text) &&
      !/(^|\s)(내|나의|제|저의)\s/.test(text) &&
      ASK_WORDS.test(text) &&
      !MAKE_WORDS.test(text),
    reason: "다른 사람의 개인 일정은 본인만 볼 수 있어 Alter도 볼 수 없습니다.",
    instead: [
      "학교 일정에 올라온 같은 날 행사 확인(get_calendar)",
      "그분께 직접 여쭤보거나, 메시지를 보낼 수 있으면 그 초안",
    ],
    // 읽기만 하고 같은 물음(그날 무슨 일이 있나)에 답하는 대안은 제안하지 말고 바로 해서 함께 답한다.
    // 제안만 하면 사용자가 한 번 더 물어야 했다(2026-12-11 4차 측정: 학교 일정 조회 없이 "확인해 드리거나").
    now: ["학교 일정에 올라온 같은 날 행사 확인(get_calendar)"],
  },
  {
    id: "display_size",
    // "Alter 답변 글씨 크기 좀 키워 줘". Altsis에는 글자 크기 설정이 없다.
    match: (text) => /(글자|글씨|폰트|화면|텍스트)\s*(크기|를?\s*(크게|작게|키워|줄여|확대|축소))/.test(text),
    reason: "Altsis와 Alter에는 글자 크기 설정이 없습니다.",
    instead: [
      "브라우저 확대: Windows는 Ctrl과 +(줄이기 Ctrl과 -, 원래대로 Ctrl과 0), Mac은 ⌘와 +",
      "휴대폰은 기기 설정의 글자 크기",
    ],
    now: [],
  },
];

const clean = (message) => String(message || "").replace(/\s+/g, " ").trim();

/** 요청이 걸리는 경계. 없으면 null. */
export const boundaryFor = (message) => {
  const text = clean(message);
  if (!text) return null;
  return BOUNDARIES.find((b) => b.match(text)) || null;
};

/** 대안 목록을 사람이 읽는 말로(괄호 속 도구 이름은 뺀다). */
export const insteadText = (boundary) =>
  (boundary?.instead || []).map((line) => line.replace(/\s*\([a-z_]+\)/g, "")).join(", ");

/**
 * 이번 턴 지침 한 줄. 경계에 걸리면 자료를 뒤지지 말고 이유와 구체적인 대안을 말하게 한다.
 */
export const boundaryNote = (message) => {
  const boundary = boundaryFor(message);
  if (!boundary) return "";
  const now = boundary.now || [];
  const offer = boundary.instead.filter((line) => !now.includes(line));
  return [
    `이번 요청은 Alter가 하지 않는 일입니다: ${boundary.reason}`,
    "그 자료를 찾는 도구는 부르지 말고, 이 이유를 한 문장으로 먼저 말하세요.",
    now.length ? `대신 이것은 지금 해서 결과를 함께 답하세요: ${now.join(" / ")}.` : "",
    offer.length ? `그 밖에 할 수 있는 일을 구체적으로 제안하세요: ${offer.join(" / ")}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
};
