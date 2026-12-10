/**
 * Alter 검색 — 질문에 필요한 표만 골라 SQL 프롬프트를 줄인다.
 *
 * 100건 테스트에서 검색 1건이 평균 약 5만 토큰이었다. 기록·활동 양식 표가 많은 학교는
 * 매 호출마다 모든 표의 DDL이 프롬프트에 들어간다. 기본 표(등록·수업·수강)는 늘 넣고,
 * 나머지는 질문의 낱말이 표의 주제나 제목과 맞을 때만 넣는다.
 * 고른 표로 SQL을 못 만들면 호출부가 전체 스키마로 다시 시도한다.
 */

/** 어떤 질문에도 넣는 표. 작고, 대부분의 질문이 여기서 끝난다. */
const CORE_TABLES = new Set(["registrations", "syllabi", "enrollments"]);

/** 고정 표 → 질문에 이 낱말이 있으면 넣는다. */
const TOPIC_WORDS = {
  enrollment_evaluations: /평가|점수|성적|등급|평균|이수|학점|채점/,
  forms: /활동|양식|응답|제출|설문|신청/,
  form_rows: /활동|양식|응답|제출|설문|신청/,
  calendar_events: /일정|행사|휴일|방학|캘린더|달력|날짜/,
  boards: /보드|게시판/,
  posts: /보드|게시|글|공지/,
};

/** 동적 표(archive_*, form_*)의 주제 낱말. */
const ARCHIVE_WORDS = /기록|상담|생활|출결|봉사|수상|진로|성별|남녀|남학생|여학생|생년|생일|인적/;
const FORM_WORDS = /활동|양식|응답|제출|설문|신청/;

/** 「제목」 안의 낱말 중 두 글자 이상. */
const titleTokens = (description) => {
  const match = String(description || "").match(/「([^」]+)」/);
  if (!match) return [];
  return match[1]
    .split(/[\s_/·,()[\]-]+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2);
};

const mentionsTitle = (question, spec) =>
  titleTokens(spec.description).some((token) => question.includes(token));

/** 질문이 이 표를 필요로 하는가. 알 수 없는 표는 넣는다(빠뜨리는 쪽보다 비용이 낫다). */
const wantsTable = (question, spec) => {
  const name = String(spec?.name || "");
  if (CORE_TABLES.has(name)) return true;
  if (TOPIC_WORDS[name]) return TOPIC_WORDS[name].test(question);
  if (name.startsWith("archive_")) return ARCHIVE_WORDS.test(question) || mentionsTitle(question, spec);
  if (name.startsWith("form_")) return FORM_WORDS.test(question) || mentionsTitle(question, spec);
  return true;
};

/**
 * 질문에 필요한 표만 고른다. 표 이름을 질문이 직접 말하면 그 표도 넣는다.
 * @param {Array<{ name: string, description?: string }>} specs
 * @param {string} message
 * @returns {{ specs: object[], narrowed: boolean }}
 */
export const pickSearchSpecs = (specs, message) => {
  const question = String(message || "");
  const all = Array.isArray(specs) ? specs : [];
  const picked = all.filter((spec) => wantsTable(question, spec) || question.includes(spec.name));
  return { specs: picked, narrowed: picked.length < all.length };
};
