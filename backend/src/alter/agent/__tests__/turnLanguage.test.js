import { parseReview } from "../reviewDraft.js";
import { languageNote } from "../runAlterAgent.js";
import { turnLanguage, turnLanguageLine } from "../turnLanguage.js";
import writeDocument from "../../tools/defs/writeDocument.tool.js";

const english = "Dear parents, school will close early at 1:00 p.m. this Friday because of teacher training.";
const korean = "학부모님께, 교원 연수로 이번 금요일 오후 1시에 조기 하교합니다. 학생들이 안전하게 귀가하도록 살펴 주세요.";

describe("이번 턴의 언어(2026-12-11 실측: 영어 조기 하교 안내가 한국어 문서로 나옴)", () => {
  test("검토는 요청한 언어로 바로잡는 것만 받는다", () => {
    expect(parseReview(JSON.stringify({ fixes: 1, content: english }), korean, "en")?.content).toBe(english);
    expect(parseReview(JSON.stringify({ fixes: 1, content: korean }), english, "en")).toBeNull();
    expect(parseReview(JSON.stringify({ fixes: 1, content: english }), korean, "ko")).toBeNull();
  });

  test("영어 요청에 한국어 본문은 한 번 돌려보낸다", async () => {
    const ctx = { userMessage: "Write a notice to parents about early dismissal this Friday at 1pm.", turnFacts: {} };
    const first = await writeDocument.handler(ctx, { title: "조기 하교 안내", content: korean });
    expect(first.draft).toBeUndefined();
    expect(first.error).toMatch(/English/);
    const second = await writeDocument.handler(ctx, { title: "조기 하교 안내", content: korean });
    expect(second.draft.kind).toBe("document");
    const fine = await writeDocument.handler(
      { userMessage: ctx.userMessage, turnFacts: {} },
      { title: "Early Dismissal", content: english }
    );
    expect(fine.draft.content).toBe(english);
  });

  test("한국어 요청의 영문 글은 막지 않는다", async () => {
    const out = await writeDocument.handler(
      { userMessage: "자매학교에 보낼 영문 편지 써 줘", turnFacts: {} },
      { title: "Letter", content: english }
    );
    expect(out.draft.kind).toBe("document");
  });

  test("영어 턴에만 언어 한 줄을 붙인다", () => {
    expect(languageNote("가정통신문 써 줘")).toBe("");
    expect(languageNote("Write a notice to parents")).toMatch(/in English/);
    expect(languageNote("이 안내문 영어로 써 줘")).toMatch(/본문은 영어로/);
  });

  test("영어 턴 안내는 학교 자료 이름을 옮기지 말라고 한다(2026-12-11 실측: 강의실 '만나1' 오역)", () => {
    expect(languageNote("Which classes am I teaching this semester?")).toMatch(/rooms.*exactly as written/);
    expect(languageNote("이번 학기 내 수업 알려 줘")).toBe("");
  });

  describe("#2735 한글 이름이 든 영어 부탁", () => {
    const academy = { i18nEnabled: true, defaultLocale: "ko" };
    const turn = (message, extra = {}) => ({ ctx: { academy, user: {}, ...extra.ctx }, input: { message, history: extra.history || [] } });

    test("이름이 따옴표 안에 있으면 영어로 답하게 하고 이름은 그대로 두게 한다", () => {
      for (const message of ['Rename the activity "과학 탐구 보고서" to "Science Report".', 'Unpublish the activity "과학 탐구".']) {
        expect(languageNote(message)).toMatch(/Write your reply and any document or draft in English/);
        expect(languageNote(message)).toMatch(/quotation marks exactly as written/);
        expect(languageNote(message)).not.toMatch(/한국어로 씁니다/);
      }
    });

    test("한국어 문장에 영어 낱말이 섞여도 한국어 그대로(줄 없음), 영어 화면이어도 같다", () => {
      const english = { ctx: { user: { locale: "en" } } };
      for (const message of ["이 activity 비공개로 바꿔 줘", "Google Classroom 연결해 줘", "이번 학기 내 수업 알려 줘"]) {
        expect(languageNote(message)).toBe("");
        expect(turnLanguage(turn(message, english))).toBe("ko");
      }
    });

    test("화면에 있는 이름은 문장에서 뺀다", () => {
      const pageContext = { chatSnapshot: { items: [{ kind: "activity", title: "과학 탐구" }] } };
      expect(turnLanguage(turn("Open 과학 탐구", { ctx: { pageContext } }))).toBe("en");
      expect(turnLanguage(turn("Open 과학 탐구"))).toBe("ko");
    });

    test("짧은 답은 화면 언어를 따르고, 학원이 언어 전환을 켜지 않았으면 앞선 말을 따른다", () => {
      expect(turnLanguage(turn("ok", { ctx: { user: { locale: "en" } } }))).toBe("en");
      expect(turnLanguage(turn("ok"))).toBe("ko");
      const history = [{ role: "user", content: "Summarize the posts in this board." }, { role: "assistant", content: "요약입니다." }];
      expect(turnLanguage({ ctx: { academy: { i18nEnabled: false }, user: { locale: "en" } }, input: { message: "ok", history } })).toBe("en");
      expect(turnLanguage({ ctx: {}, input: { message: "ok" } })).toBe("ko");
    });

    test("스킬 턴의 언어 줄도 같은 함수다", () => {
      expect(turnLanguageLine(turn('Unpublish the activity "과학 탐구".'))).toBe(languageNote('Unpublish the activity "과학 탐구".'));
      expect(turnLanguageLine(turn("今日の予定は？"))).toMatch(/일본어/);
    });
  });
});
