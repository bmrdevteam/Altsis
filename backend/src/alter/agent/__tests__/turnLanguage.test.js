import { parseReview } from "../reviewDraft.js";
import { languageNote } from "../runAlterAgent.js";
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
});
