import fs from "fs";
import path from "path";
import { answerLanguage, languageLine, sentenceLanguage } from "../answerLanguage.js";

const ALTER = path.resolve(process.cwd(), "src/alter");

describe("답할 언어는 문장의 뼈대로 정한다(#2735: 한글 이름이 든 영어 부탁에 한국어로 답함)", () => {
  // [말, 문장만 본 언어(null=모름), 화면 이름]
  test.each([
    // 이슈의 문장: 이름은 따옴표 안
    ['Rename the activity "과학 탐구 보고서" to "Science Report".', "en"],
    ['Unpublish the activity "과학 탐구".', "en"],
    ["Summarize the posts in this board.", "en"],
    ["Unpublish the activity 「과학 탐구」.", "en"],
    ["Open '과학 탐구'", "en"],
    ["Open `과학 탐구`", "en"],
    // 따옴표 없이 영어 문장에 한글 이름
    ["Rename 과학 탐구 to Science", "en"],
    ["Don't publish 과학 탐구 yet, it's not ready", "en"],
    ["Unpublish the activity 과학 탐구", null],
    ["Open 과학 탐구", "en", ["과학 탐구"]],
    // 한국어 문장에 영어 낱말
    ["이 activity 비공개로 바꿔 줘", "ko"],
    ["Google Classroom 연결해 줘", "ko"],
    ["Google Classroom 연결", "ko"],
    ["공지 써 줘 notice", "ko"],
    ['"Science Lab" 보드 열어 줘', "ko"],
    ["이 링크 요약해 줘 https://example.com/some/long/path", "ko"],
    ["가정통신문 써 줘", "ko"],
    ["ㅇㅋ", "ko"],
    // 문장만으로는 모름
    ["ok", null],
    ["Thank you", null],
    ["PDF", null],
    ["12", null],
    ["과학 탐구", null, ["과학 탐구"]],
    ["今日の予定は？", "ja"],
  ])("%s → %s", (message, expected, names = []) => {
    expect(sentenceLanguage(message, { names })).toBe(expected);
  });

  test("모르면 화면 언어, 그다음 앞선 사용자 말, 그다음 한국어", () => {
    expect(answerLanguage({ message: "ok", screenLocale: "en" })).toBe("en");
    expect(answerLanguage({ message: "ok", screenLocale: "ko", earlier: ["Summarize the posts in this board."] })).toBe("ko");
    expect(answerLanguage({ message: "ok", earlier: ["이번 주 일정 알려 줘", "Summarize the posts in this board."] })).toBe("en");
    expect(answerLanguage({ message: "ok", earlier: ["Summarize the posts in this board.", "이번 주 일정 알려 줘"] })).toBe("ko");
    expect(answerLanguage({ message: "ok" })).toBe("ko");
    expect(answerLanguage({ message: "Unpublish the activity 과학 탐구", screenLocale: "en" })).toBe("en");
  });

  test("쓴 말이 화면 언어보다 앞선다", () => {
    expect(answerLanguage({ message: "이번 주 일정 알려 줘", screenLocale: "en" })).toBe("ko");
    expect(answerLanguage({ message: "Google Classroom 연결해 줘", screenLocale: "en" })).toBe("ko");
    expect(answerLanguage({ message: "Summarize the posts in this board.", screenLocale: "ko" })).toBe("en");
    expect(answerLanguage({ message: 'Unpublish the activity "과학 탐구".', screenLocale: "ko" })).toBe("en");
  });

  test("영어 줄은 이름과 따옴표 글을 옮기지 말라고 한다. 한국어 답에는 줄이 없다", () => {
    expect(languageLine({ reply: "ko", doc: "ko" })).toBe("");
    expect(languageLine({ reply: "en", doc: "en" })).toMatch(/reply and any document or draft in English/);
    expect(languageLine({ reply: "en", doc: "en" })).toMatch(/quotation marks exactly as written.*do not translate/);
    expect(languageLine({ reply: "en", doc: "ko" })).toMatch(/reply in English.*draft in Korean/);
    // 되묻는 카드의 물음·보기도 영어로(시험 376). 한국어 턴에는 줄이 없다.
    for (const doc of ["en", "ko"]) expect(languageLine({ reply: "en", doc })).toMatch(/question card.*option labels.*in English too/);
    expect(languageLine({ reply: "ko", doc: "en" })).toMatch(/본문은 영어로.*답은 한국어/);
    expect(languageLine({ reply: "ja" })).toMatch(/일본어로 답하세요/);
  });
});

describe("답할 언어를 정하는 곳은 하나다", () => {
  const sources = (dir) =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return ["__tests__", "eval", "node_modules"].includes(entry.name) ? [] : sources(full);
      return entry.name.endsWith(".js") ? [full] : [];
    });
  // Alter 폴더와, 옛 경로로 남은 Alter 서비스(services/alter*.js)
  const SERVICES = path.resolve(ALTER, "../services");
  const legacy = fs.readdirSync(SERVICES).filter((name) => /^alter.*\.js$/.test(name)).map((name) => path.join(SERVICES, name));
  const files = [...sources(ALTER), ...legacy].map((file) => ({ name: path.relative(ALTER, file).split(path.sep).join("/"), text: fs.readFileSync(file, "utf8") }));
  const using = (pattern) => files.filter((file) => pattern.test(file.text)).map((file) => file.name).sort();

  test("답 끝 문장과 도구 문맥(ctx.turnLanguage — 안내 검색의 언어판)의 언어는 턴 언어를 쓴다(에이전트 턴·칩 초안)", () => {
    expect(using(/\bturnLanguage\(/)).toEqual(["../services/alterSkillChecks.js", "agent/postProcess/steps.js", "agent/runAlterAgent.js", "agent/turnLanguage.js"]);
  });

  test("옛 판별(replyLanguage·answerLanguageHint)이 남지 않았다", () => {
    expect(using(/\b(replyLanguage|answerLanguageHint)\b/)).toEqual([]);
  });

  test("문장 판단은 core/answerLanguage.js에만 있고, 부르는 곳은 문서 언어와 턴 언어 둘뿐이다", () => {
    expect(using(/\b(sentenceLanguage|answerLanguage)\(/)).toEqual(["agent/turnLanguage.js", "core/answerLanguage.js", "core/docContracts.js"]);
  });

  test("모델에 가는 언어 줄은 한 곳에서만 만든다", () => {
    expect(using(/(This (request|question) is in English|일본어로 답하세요)/)).toEqual(["core/answerLanguage.js"]);
    expect(using(/\bturnLanguageLine\(/)).toEqual(["agent/turnNotes/local.js", "runners/chat/planTurn.js", "runners/skill/run.js"]);
  });
});
