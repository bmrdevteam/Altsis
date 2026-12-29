/**
 * 접속 기록의 이름(User-Agent)으로 가르는 봇. 위에서부터 처음 맞는 것을 쓴다.
 *
 * 이름은 흉내 낼 수 있고, 사람의 브라우저를 움직이는 AI는 사람과 같은 이름을 보낸다.
 * 그래서 보여 주는 데만 쓰고 막거나 상한을 거는 근거로 쓰지 않는다.
 *
 * purpose: training(AI 학습), aiSearch(AI 검색), asked(사람이 시켜서 온 것), search(검색 엔진)
 */
export const KNOWN_BOTS = [
  { name: "GPTBot", purpose: "training" },
  { name: "OAI-SearchBot", purpose: "aiSearch" },
  { name: "ChatGPT-User", purpose: "asked" },
  { name: "ClaudeBot", purpose: "training" },
  { name: "Claude-SearchBot", purpose: "aiSearch" },
  { name: "Claude-User", purpose: "asked" },
  { name: "PerplexityBot", purpose: "aiSearch" },
  { name: "Perplexity-User", purpose: "asked" },
  { name: "GrokBot", purpose: "asked" },
  { name: "CCBot", purpose: "training" },
  { name: "Bytespider", purpose: "training" },
  { name: "meta-externalagent", purpose: "training" },
  { name: "Amazonbot", purpose: "training" },
  { name: "Googlebot", purpose: "search" },
  { name: "Yeti", purpose: "search" },
  { name: "bingbot", purpose: "search" },
  { name: "Daum", purpose: "search" },
  { name: "Applebot", purpose: "search" },
  { name: "DuckDuckBot", purpose: "search" },
];

/** 이름은 모르지만 사람의 브라우저가 아닌 것. CUBOT은 휴대폰 이름이라 뺀다. */
const OTHER_PROGRAM = /(?<!cu)bot\b|crawl|spider|scrap|preview|externalhit|headless|curl|wget|python|java\/|go-http|node|axios|okhttp|libwww|httpclient/i;

/**
 * @param {string} userAgent
 * @returns {string} UsageStat(visit)의 열쇠: `bot:<이름>`, `other`, `person`
 */
export const visitorKey = (userAgent) => {
  const text = String(userAgent || "").toLowerCase();
  const bot = KNOWN_BOTS.find(({ name }) => text.includes(name.toLowerCase()));
  if (bot) return `bot:${bot.name}`;
  return !text.startsWith("mozilla/") || OTHER_PROGRAM.test(text) ? "other" : "person";
};
