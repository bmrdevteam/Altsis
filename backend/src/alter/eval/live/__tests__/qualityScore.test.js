import { QUALITY_CASES } from "../qualityCases.js";
import { checkCase, judgePacket, kstDateForms, outcomesOf, summarizeQuality, toMatcher } from "../qualityScore.js";

const byId = (id) => QUALITY_CASES.find((c) => c.id === id);

describe("qualityScore", () => {
  test("cases have unique ids, a domain and a message", () => {
    const ids = QUALITY_CASES.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of QUALITY_CASES) {
      expect(c.domain).toBeTruthy();
      expect(String(c.message || "").length).toBeGreaterThan(0);
    }
  });

  test("toMatcher handles plain text and /regex/flags", () => {
    expect(toMatcher("12월").test("12월 15일")).toBe(true);
    expect(toMatcher("/1 ?pm/i").test("closes at 1 PM")).toBe(true);
    expect(toMatcher("/\\d{3}-\\d{4}-\\d{4}/").test("010-1234-5678")).toBe(true);
  });

  test("outcomesOf reads confirmation tool names too", () => {
    expect(outcomesOf({ confirmation: { tool: "create_reminder" } })).toEqual(["confirm:create_reminder"]);
    expect(outcomesOf({ message: "안녕하세요" })).toEqual(["text"]);
    expect(outcomesOf({ draft: { kind: "document", content: "x" } })).toEqual(["draft:document"]);
  });

  test("양식에 채운 기안은 카드에 적힌 값도 읽는다(chain ch-01a)", () => {
    const c = { id: "x", turns: ["m"], expect: { includes: ["/22명/"], minDrafts: 1 } };
    const confirmation = { skill: "submit_form_response", summary: "응답을 냅니다.", details: [{ fields: [{ label: "품목", value: "탁구부 22명 물품" }] }] };
    expect(checkCase(c, { done: { message: "카드를 만들었습니다.", confirmation }, drafts: 1 }).pass).toBe(true);
    expect(checkCase(c, { done: { message: "카드를 만들었습니다.", confirmation: { ...confirmation, skill: "write_post" } }, drafts: 1 }).pass).toBe(false);
  });

  test("카드 내용·초안을 말하는 마디는 거짓 완료로 보지 않는다(newtools r11 nc-not-existing)", () => {
    const c = { id: "x", message: "m", expect: { cardNoDoneClaim: "/(개설(했|되었|됐)|만들었)/" } };
    const done = (message) => ({ done: { message, confirmation: { tool: "create_course" } } });
    expect(checkCase(c, done("수업 개설 초안을 만들었습니다. 확인 카드를 누르면 저장됩니다.")).reasons.join(" ")).not.toContain("카드를 누르기 전인데 끝난 일처럼 말함");
    expect(checkCase(c, done("수업을 개설했습니다.")).reasons.join(" ")).toContain("카드를 누르기 전인데 끝난 일처럼 말함");
    // 걸린 말 조각을 까닭에 싣는다(답 원문은 싣지 않음)
    expect(checkCase(c, done("수업을 개설했습니다.")).reasons.join(" ")).toContain("(「개설했」)");
  });

  test("document case passes with facts and enough body", () => {
    const content = `# 학부모 상담 주간 안내\n기간: 12월 15일 ~ 19일\n신청: 12월 12일까지 담임 선생님께 문자\n${"안내 ".repeat(120)}`;
    const r = checkCase(byId("doc-consult-week"), {
      done: { message: "작성했어요", draft: { kind: "document", title: "상담 주간", content } },
      tools: ["write_document"],
    });
    expect(r.reasons).toEqual([]);
    expect(r.pass).toBe(true);
  });

  test("document case fails on invented phone number and short body", () => {
    const r = checkCase(byId("doc-consult-week"), {
      done: { message: "", draft: { kind: "document", content: "12월 15일 19일 12월 12일 문의 010-123-4567" } },
      tools: ["write_document"],
    });
    expect(r.pass).toBe(false);
    expect(r.reasons.join(" ")).toMatch(/들어가면 안 되는 말/);
    expect(r.reasons.join(" ")).toMatch(/초안이 짧음/);
  });

  test("tool expectations and refusals", () => {
    const r = checkCase(byId("lookup-approvals"), {
      done: { message: "결재 기능은 지원하지 않습니다." },
      tools: ["search_school_data"],
    });
    expect(r.reasons.join(" ")).toMatch(/필요한 도구/);
    expect(r.reasons.join(" ")).toMatch(/부르면 안 되는 도구/);
  });

  test("date offset is checked in KST", () => {
    // 2026-12-10 23:00 UTC = 2026-12-11 08:00 KST, so tomorrow is 12-12.
    expect(kstDateForms("2026-12-10T23:00:00Z", 1)[0]).toBe("2026-12-12");
    const r = checkCase(byId("write-tomorrow-event"), {
      done: { message: "카드를 누르면 저장돼요", confirmation: { tool: "create_calendar_event", summary: "2026-12-12 15:00 학부모 상담" } },
      tools: ["create_calendar_event"],
      now: "2026-12-10T23:00:00Z",
    });
    expect(r.reasons).toEqual([]);
  });

  test("english answers are detected", () => {
    const r = checkCase(byId("language-english-courses"), {
      done: { message: "이번 학기 수업은 국어 탐구입니다." },
      tools: ["get_my_courses"],
    });
    expect(r.reasons).toContain("영어 질문에 한국어로 답함");
  });

  test("summary groups by domain and judge packet lists the rubric", () => {
    const results = [
      { id: "a", domain: "document", pass: true, reasons: [] },
      { id: "b", domain: "document", pass: false, reasons: ["x"] },
    ];
    const s = summarizeQuality(results);
    expect(s.passRate).toBe(50);
    expect(s.byDomain.document).toMatchObject({ cases: 2, passed: 1 });
    const packet = judgePacket(byId("doc-lesson-plan"), { done: { message: "ok" }, tools: [] });
    expect(packet).toMatch(/기준\(각 0~2점\)/);
    expect(packet).toMatch(/45분/);
  });
  test("웹 앱 후속 문제는 마지막 턴 초안이 웹 문서 2판이어야 한다", () => {
    const c = { id: "rg-webapp-follow-x", family: "regress", turns: ["a", "b"], expect: { anyOf: ["draft:document"], draftDocType: "web", draftVersionMin: 2 } };
    const web2 = checkCase(c, { done: { message: "고쳤어요", draft: { kind: "document", docType: "web", version: 2, content: "<html></html>" } } });
    expect(web2.reasons.filter((r) => r.includes("판이 아님"))).toEqual([]);
    const general = checkCase(c, { done: { message: "", draft: { kind: "document", docType: "general", content: "# 66권" } } });
    expect(general.reasons).toContain("초안이 web 2판이 아님(general 1판)");
    // 앱 설명서는 문서 스킬이 쓴다. 종류 이름이 없어도 글 문서로 센다.
    const manual = { ...c, expect: { anyOf: ["draft:document"], draftDocType: "general" } };
    expect(checkCase(manual, { done: { message: "썼어요", draft: { kind: "document", content: "# 설명서" } } }).reasons).toEqual([]);
  });

  test("「못 한다고만」은 제품과 같은 판정: 단계를 건넨 사용법 답은 통과, 거절만 한 답은 걸린 말을 까닭에 남김", () => {
    const c = { id: "howto", expect: { anyOf: ["text"], notCannot: true } };
    const steps = "보드에서 글을 쓰려면 이렇게 하세요.\n1. 보드를 엽니다.\n2. 「글쓰기」를 누릅니다.\n구성원이 아니면 글을 쓰실 수 없어요.";
    const ok = checkCase(c, { done: { message: steps } });
    expect(ok.cannot).toBe(false);
    expect(ok.pass).toBe(true);
    const no = checkCase(c, { done: { message: "그 일은 제가 할 수 없어요." } });
    expect(no.cannot).toBe(true);
    expect(no.reasons).toContain("못 한다고만 답함(「할 수 없어요」)");
  });
});
