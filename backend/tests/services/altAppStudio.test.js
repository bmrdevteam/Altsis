import { validateHtml } from "../../src/services/altAppPackage.js";
import { LIMITS, policyFromShare, shareFromPolicy } from "../../src/services/altAppPolicy.js";
import { CANNED_APPS, applyMockEdit, ensureFullHeight, pickCannedKind } from "../../src/services/altAppCanned.js";
import { appIconPng } from "../../src/services/altAppIcon.js";
import {
  GENERIC_APP_SUGGESTIONS,
  buildAskContext,
  generateAppDraft,
  mockAskAnswer,
  normalizeSuggestions,
  parseAppStudioResponse,
  replyFromChanges,
} from "../../src/services/altAppStudio.js";

describe("앱 스튜디오", () => {
  const previous = process.env.ALT_APP_STUDIO_MOCK;

  afterEach(() => {
    process.env.ALT_APP_STUDIO_MOCK = previous;
  });

  test("화면 용량 한도는 2MB다", () => {
    expect(LIMITS.htmlBytes).toBe(2 * 1024 * 1024);
  });

  test("예시 앱은 말의 종류를 고르고 화면 검사를 통과한다", () => {
    expect(pickCannedKind("독서 토론 투표를 만들어 줘")).toBe("vote");
    expect(pickCannedKind("실험 관찰 기록")).toBe("experiment");
    expect(pickCannedKind("객관식 퀴즈")).toBe("quiz");
    expect(pickCannedKind("독서 기록장")).toBe("reading");
    for (const app of Object.values(CANNED_APPS)) {
      expect(() => validateHtml(app.html)).not.toThrow();
      expect(app.html).not.toMatch(/<script[^>]+src\s*=/i);
    }
  });

  test("고치기 예시는 색과 제목을 바꾼다", () => {
    const next = applyMockEdit(CANNED_APPS.reading.html, "버튼을 초록색으로 바꿔 줘");
    expect(next.html).toContain('data-accent="green"');
    expect(next.html).toContain('data-theme="bmr"');
    const titled = applyMockEdit(next.html, "제목을 「우리 반 독서록」으로 바꿔 줘");
    expect(titled.html).toContain("우리 반 독서록");
    expect(() => validateHtml(titled.html)).not.toThrow();
  });

  test("화면 검사가 실패하면 한 번만 다시 만든다", async () => {
    const calls = [];
    const draft = await generateAppDraft({
      message: "독서 기록장",
      mode: "draft",
      generate: async (repairError) => {
        calls.push(repairError);
        if (!repairError) return "<<<HTML>>>\n<script src=\"evil.js\"></script>\n<<<END>>>";
        return `<<<META>>>{"dataNeeds":${JSON.stringify(CANNED_APPS.reading.dataNeeds)}}\n<<<HTML>>>\n${CANNED_APPS.reading.html}\n<<<END>>>`;
      },
    });
    expect(calls[0]).toBeNull();
    expect(calls[1]).toContain("[ext-resource]");
    expect(draft.html).toContain("독서 기록장");
  });

  test("두 번째도 실패하면 이전 화면과 이유를 돌려준다", async () => {
    const kept = await generateAppDraft({
      message: "퀴즈",
      currentHtml: "<html><body><p>이전</p></body></html>",
      mode: "draft",
      generate: async () => "<<<HTML>>>\n<script src=\"evil.js\"></script>\n<<<END>>>",
    });
    expect(kept.keptPrevious).toBe(true);
    expect(kept.html).toContain("이전");
    expect(kept.reply).toContain("[ext-resource]");
  });

  test("메타와 화면을 함께 읽는다", () => {
    const parsed = parseAppStudioResponse(`<<<META>>>
{"title":"독서","description":"설명","reply":"만들었어요","dataNeeds":[{"name":"entries","label":"기록","fields":[{"key":"title","label":"제목","type":"string","required":true}]}],"capabilities":["ai"],"share":{"whoCanSubmit":"members","whoCanSee":"all"}}
<<<HTML>>>
${CANNED_APPS.reading.html}
<<<END>>>`);
    expect(parsed.title).toBe("독서");
    expect(parsed.dataNeeds[0].name).toBe("entries");
    expect(parsed.capabilities).toContain("ai");
    expect(parsed.share.whoCanSee).toBe("all");
  });

  test("화면은 세로를 채우고, 제안이 없으면 앱에 맞는 기본 문장을 쓴다", () => {
    expect(CANNED_APPS.quiz.html).toContain('data-theme="bmr"');
    expect(CANNED_APPS.quiz.html).toContain("btn");
    expect(CANNED_APPS.reading.html).toContain("btn-primary");
    expect(CANNED_APPS.quiz.html).not.toContain("max-width: 720px");
    const filled = ensureFullHeight("<html><head></head><body><p>앱</p></body></html>");
    expect(filled).toContain("100dvh");
    expect(ensureFullHeight(filled)).toBe(filled);
    expect(normalizeSuggestions(["  글자를 키워 줘  ", "", 1])).toEqual(["글자를 키워 줘", "1"]);
    expect(GENERIC_APP_SUGGESTIONS[0]).toContain("글자");
  });

  test("고친 내용은 1-2줄로 말하고, 체크박스는 맨 아래에 넣는다", () => {
    const edited = applyMockEdit(CANNED_APPS.reading.html, "맨 아래에 확인 체크박스를 넣어 줘");
    expect(edited.html).toContain("type=\"checkbox\"");
    expect(edited.changes[0]).toContain("맨 아래");
    expect(replyFromChanges(edited.changes, "기본")).toBe(edited.changes.slice(0, 2).join(" "));
    expect(replyFromChanges([], "기본 안내")).toBe("기본 안내");
    const parsed = parseAppStudioResponse(`<<<META>>>
{"changes":["글자를 키웠습니다. 제목입니다.","버튼을 키웠습니다."]}
<<<HTML>>>
${CANNED_APPS.quiz.html}
<<<END>>>`);
    expect(parsed.changes).toHaveLength(2);
  });

  test("홈 화면 아이콘은 PNG다", () => {
    const png = appIconPng("퀴즈", 32);
    expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    expect(png.length).toBeGreaterThan(40);
  });

  test("질문에는 내 기록만, 개인정보는 가린 채로 넣는다", () => {
    const packed = buildAskContext([
      {
        createdAt: "2026-12-02T00:00:00.000Z",
        data: { title: "실험", note: "010-1234-5678", email: "student@school.kr" },
      },
    ]);
    expect(packed).toHaveLength(1);
    expect(packed[0].fields.note).toBe("[연락처]");
    expect(packed[0].fields.email).toBe("[이메일]");
    expect(JSON.stringify(packed)).not.toContain("owner");
    const answer = mockAskAnswer("중요한 점을 알려 줘", packed);
    expect(answer).toContain("1건");
    expect(answer).not.toContain("010-1234-5678");
  });

  test("남기기와 보기는 저장용 값으로 바뀐다", () => {
    expect(policyFromShare({ whoCanSubmit: "members", whoCanSee: "own" })).toBe("submission");
    expect(policyFromShare({ whoCanSubmit: "members", whoCanSee: "all" })).toBe("shared");
    expect(policyFromShare({ whoCanSubmit: "staff", whoCanSee: "own" })).toBe("dashboard");
    expect(shareFromPolicy("shared")).toEqual({ whoCanSubmit: "members", whoCanSee: "all" });
  });

  test("모의 모드는 키 없이 독서 기록장을 돌려준다", async () => {
    process.env.ALT_APP_STUDIO_MOCK = "1";
    const draft = await generateAppDraft({ message: "독서 기록장 만들어 줘", mode: "draft" });
    expect(draft.title).toBe("독서 기록장");
    expect(() => validateHtml(draft.html)).not.toThrow();
  });
});
