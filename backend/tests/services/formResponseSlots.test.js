import {
  extractDocResponseSlots,
  fillDocResponseSlotsInOrder,
  inferDocResponseSlots,
  isAcceptableMergedDocResponse,
  isBrokenDocResponseImageDump,
  looksLikeFullDocRewrite,
  mergeDocResponseTemplate,
  parseDocResponseSlotFills,
  preservesDocResponseSkeleton,
  redactImagesForPrompt,
  resolveDocResponseSlots,
  sanitizeAiDocResponseFill,
  scrubDocResponseMarkers,
  hasDocResponseMarkers,
  pickDocResponseBase,
} from "../../src/services/formResponseSlots.js";
import { truncateText } from "../../src/services/aiPromptPolicy.js";
import { looseSlotMarkers } from "../../src/services/formResponseSlotMarkers.js";

describe("formResponseSlots", () => {
  const template = `# 기안

![logo](https://example.com/a.png)

| 수신 | 경유 |
| :--- | :--- |
| 교장 | 교감 |

제목: (작성)

(본문 작성)

금액: (금액 작성)
`;

  it("extracts standard, idiom, and legacy slots in order", () => {
    const md = "A (작성) B (본문 작성) C (기입) D (이곳에 입력하세요.) E";
    const slots = extractDocResponseSlots(md);
    expect(slots.map((s) => s.raw)).toEqual([
      "(작성)",
      "(본문 작성)",
      "(기입)",
      "(이곳에 입력하세요.)",
    ]);
  });

  it("fills slots in order", () => {
    const out = fillDocResponseSlotsInOrder("제목:(작성)\n(본문 작성)", [
      "구입 계획",
      "다음과 같이 보고합니다.",
    ]);
    expect(out).toBe("제목:구입 계획\n다음과 같이 보고합니다.");
  });

  it("merges SLOT markers into template skeleton", () => {
    const ai = `<<<SLOT (작성)>>>
교재 구입 계획
<<<END_SLOT>>>
<<<SLOT (본문 작성)>>>
본문입니다.
<<<END_SLOT>>>
<<<SLOT (금액 작성)>>>
243,000원
<<<END_SLOT>>>`;
    const out = mergeDocResponseTemplate(template, ai);
    expect(out).toContain("![logo](https://example.com/a.png)");
    expect(out).toContain("| 수신 | 경유 |");
    expect(out).toContain("교재 구입 계획");
    expect(out).toContain("본문입니다.");
    expect(out).toContain("243,000원");
    expect(out).not.toContain("(작성)");
    expect(out).not.toContain("(본문 작성)");
  });

  it("when AI rewrites from scratch, keeps skeleton and fills body slot", () => {
    const ai =
      "2026학년도 교재 구입 계획을 다음과 같이 보고합니다.\n\n1. 관련\n2. 목적";
    const out = mergeDocResponseTemplate(template, ai);
    expect(out).toContain("![logo](https://example.com/a.png)");
    expect(out).toContain("| 수신 | 경유 |");
    expect(out).toContain(ai);
    expect(out).toContain("제목: (작성)"); // 제목 슬롯은 유지
    expect(out).toContain("금액: (금액 작성)");
    expect(out).not.toContain("(본문 작성)");
  });

  it("rejects full-document rewrite without SLOT markers (keeps base)", () => {
    const filled = template
      .replace("(작성)", "구입 계획")
      .replace("(본문 작성)", "본문")
      .replace("(금액 작성)", "1원");
    expect(preservesDocResponseSkeleton(template, filled)).toBe(true);
    expect(looksLikeFullDocRewrite(filled)).toBe(true);
    expect(mergeDocResponseTemplate(template, filled).trim()).toBe(
      template.trim()
    );
  });

  it("infers empty table cells and label blanks when no explicit slots", () => {
    const md = `| 수신 | 제목 |
| :--- | :--- |
| 교장 |  |

제목:

본문 ____
`;
    const inferred = inferDocResponseSlots(md);
    expect(inferred.length).toBeGreaterThanOrEqual(2);
    expect(inferred.some((s) => s.label === "제목")).toBe(true);
    expect(inferred.some((s) => /본문/.test(s.label))).toBe(true);
    // 빈 표 셀(제목 열)도 추론
    expect(
      inferred.some((s) => s.label === "교장" || s.label === "제목")
    ).toBe(true);
    expect(resolveDocResponseSlots(md).length).toBe(inferred.length);

    const ai = `<<<SLOT 제목>>>
교재 구입
<<<END_SLOT>>>
<<<SLOT 본문>>>
보고합니다.
<<<END_SLOT>>>`;
    const out = mergeDocResponseTemplate(md, ai);
    expect(out).toContain("| 수신 | 제목 |");
    expect(out).toContain("교장");
    expect(out).toContain("교재 구입");
    expect(out).toContain("보고합니다.");
    expect(out).not.toContain("____");
  });

  it("puts required explicit (작성) slots first-class and lists other blank cells as optional", () => {
    const md = `| 수신 | 제목 |
| :--- | :--- |
| 교장 |  |

제목: (작성)
`;
    const explicit = extractDocResponseSlots(md);
    expect(explicit.map((s) => s.raw)).toEqual(["(작성)"]);
    const slots = resolveDocResponseSlots(md);
    expect(slots.filter((s) => !s.optional)).toMatchObject([{ raw: "(작성)", name: "제목", start: explicit[0].start }]);
    // 이름 없는 글이 선택 칸으로 새지 않는다(#2481)
    expect(mergeDocResponseTemplate(md, "<<<SLOT (작성)>>>\n새 제목\n<<<END_SLOT>>>")).toBe(md.replace("(작성)", "새 제목"));
  });

  it("infers empty HTML table cells (TipTap draft) and fills via SLOT", () => {
    const html = `<table>
<tr><td>수신</td><td>내부결재</td><td>경유</td><td><p><br></p></td></tr>
<tr><td>제목</td><td colspan="3"></td></tr>
<tr><td>담당자</td><td>&nbsp;</td><td>협조자</td><td>교육지원실장</td></tr>
</table>
<p>본문</p>`;
    const inferred = inferDocResponseSlots(html);
    expect(inferred.length).toBeGreaterThanOrEqual(2);
    expect(inferred.some((s) => s.label === "경유")).toBe(true);
    expect(inferred.some((s) => s.label === "제목")).toBe(true);
    expect(inferred.some((s) => s.label === "담당자")).toBe(true);

    const ai = `<<<SLOT 경유>>>
행정실
<<<END_SLOT>>>
<<<SLOT 제목>>>
물품 구입 기안
<<<END_SLOT>>>
<<<SLOT 담당자>>>
조은길
<<<END_SLOT>>>`;
    const out = mergeDocResponseTemplate(html, ai);
    expect(out).toContain("<table>");
    expect(out).toContain("내부결재");
    expect(out).toContain("행정실");
    expect(out).toContain("물품 구입 기안");
    expect(out).toContain("조은길");
    expect(out).toContain("교육지원실장");
    // 전체 HTML 재작성은 거부
    const rewrite = `<table><tr><td>수신</td><td>새값</td></tr></table>`;
    expect(mergeDocResponseTemplate(html, rewrite).trim()).toBe(html.trim());
  });

  it("parses slot fill blocks", () => {
    const fills = parseDocResponseSlotFills(`<<<SLOT (금액 작성)>>>
10,000
<<<END_SLOT>>>`);
    expect(fills).toEqual([{ key: "(금액 작성)", value: "10,000" }]);
  });

  it("redacts data-uri images for prompt", () => {
    const md = "A ![a](data:image/png;base64,AAAA) B";
    expect(redactImagesForPrompt(md)).toBe("A ![a](<<KEEP_IMAGE_1>>) B");
  });

  it("strips broken data-uri dump from AI fill", () => {
    const dump = `본문\n![] (data:image/png;base64,${"A".repeat(300)})\n끝`;
    const cleaned = sanitizeAiDocResponseFill(dump);
    expect(cleaned).toContain("본문");
    expect(cleaned).toContain("끝");
    expect(cleaned).not.toMatch(/data:image/);
  });

  it("keeps template when AI only returns base64 image dump", () => {
    const base = `![logo](data:image/png;base64,LOGOdata)\n| 수신 |\n| --- |\n\n(본문 작성)\n`;
    const ai = `![] (data:image/png;base64,${"B".repeat(400)})`;
    const out = mergeDocResponseTemplate(base, ai);
    expect(out).toContain("![logo](data:image/png;base64,LOGOdata)");
    expect(out).toContain("(본문 작성)");
    expect(out).not.toMatch(/BBBB/);
    // byField 제외 조건: merge 결과가 base와 동일
    expect(out.trim()).toBe(base.trim());
  });

  it("rejects truncated logo dump as unacceptable merge (byField must omit)", () => {
    const logo = "A".repeat(20000);
    const base = `![logo](data:image/png;base64,${logo})
| 수신 | 경유 |
| :--- | :--- |
| 교장 | 교감 |

(본문 작성)
`;
    const aiDump = `![] (data:image/png;base64,${"B".repeat(400)})`;
    const merged = mergeDocResponseTemplate(base, aiDump);
    expect(merged.trim()).toBe(base.trim());

    // 과거 버그: merge===base 인데 truncate 하면 로고만 남은 쓰레기 ≠ base → byField 진입
    const wronglyTruncated = truncateText(merged, 14000);
    expect(wronglyTruncated.trim()).not.toBe(base.trim());
    expect(isAcceptableMergedDocResponse(base, wronglyTruncated)).toBe(false);

    const filled = mergeDocResponseTemplate(
      base,
      `<<<SLOT (본문 작성)>>>\n보고합니다.\n<<<END_SLOT>>>`
    );
    expect(filled).toContain("보고합니다.");
    expect(filled).toContain("| 수신 | 경유 |");
    expect(filled.length).toBeGreaterThan(14000);
    expect(isAcceptableMergedDocResponse(base, filled)).toBe(true);
    // 병합본은 truncate 하지 않아야 한다
    expect(isAcceptableMergedDocResponse(base, truncateText(filled, 14000))).toBe(
      false
    );
  });

  it("SLOT image-dump fill does not overwrite template", () => {
    const base = `![logo](data:image/png;base64,LOGO)\n| 수신 |\n| --- |\n\n(본문 작성)\n`;
    const ai = `<<<SLOT (본문 작성)>>>
![] (data:image/png;base64,${"C".repeat(300)})
<<<END_SLOT>>>`;
    const out = mergeDocResponseTemplate(base, ai);
    expect(out.trim()).toBe(base.trim());
    expect(isBrokenDocResponseImageDump(ai)).toBe(true);
  });

  it("marks filled slots as changed from base", () => {
    const base = "제목:(작성)\n\n(본문 작성)\n";
    const ai = `<<<SLOT (작성)>>>
구입 계획
<<<END_SLOT>>>
<<<SLOT (본문 작성)>>>
보고합니다.
<<<END_SLOT>>>`;
    const out = mergeDocResponseTemplate(base, ai);
    expect(out.trim()).not.toBe(base.trim());
    expect(out).toContain("구입 계획");
    expect(out).toContain("보고합니다.");
  });
});

describe("기안문 내부 표시와 새로 작성 바탕 (#851)", () => {
  const tpl = `| 구분 | 내용 |
| :--- | :--- |
| 제목 | (제목 작성) |
| 본문 | (본문 작성) |
| 공개 |  |`;

  test("닫는 표시를 빠뜨린 칸은 다음 칸 앞에서 끊고, 목록 번호·(추론)을 따라 쓴 이름도 칸 이름으로 맞춘다", () => {
    const fills = parseDocResponseSlotFills(
      "<<<SLOT 1. (제목 작성) (추론)>>>\n새 제목\n<<<SLOT 2. (본문 작성)>>>\n새 본문입니다.\n<<<END_SLOT>>>"
    );
    expect(fills).toEqual([
      { key: "1. (제목 작성) (추론)", value: "새 제목" },
      { key: "2. (본문 작성)", value: "새 본문입니다." },
    ]);
    const merged = mergeDocResponseTemplate(
      tpl,
      "<<<SLOT 2. (본문 작성)>>>\n새 본문입니다.\n<<<SLOT 1. (제목 작성) (추론)>>>\n새 제목"
    );
    expect(merged).toContain("| 제목 | 새 제목 |");
    expect(merged).toContain("| 본문 | 새 본문입니다. |");
    expect(merged).not.toMatch(/SLOT|추론|<<<|>>>/);
  });

  test("AI 값에 섞인 내부 표시는 지우고, 병합본에 남았는지 따로 잰다", () => {
    expect(sanitizeAiDocResponseFill("문구류 구입 <<>> (추론)>>> END_SLOT 영수증").replace(/\s+/g, " ")).toBe("문구류 구입 영수증");
    expect(scrubDocResponseMarkers("<<<SLOT 3 (추론)>>>값<<<END_SLOT>>>")).toBe("값");
    expect(hasDocResponseMarkers("| 공개 | 값 <<<END_SLOT>>> |", tpl)).toBe(true);
    expect(hasDocResponseMarkers("| 공개 | 값 |", tpl)).toBe(false);
  });

  test("새로 작성은 양식 원본에서, 다듬기는 지금 응답에서 시작한다", () => {
    const filled = tpl.replace("(제목 작성)", "옛 제목").replace("(본문 작성)", "옛 본문");
    expect(pickDocResponseBase({ writeMode: "create", template: tpl, current: filled })).toBe(tpl);
    expect(pickDocResponseBase({ writeMode: "refine", template: tpl, current: filled })).toBe(filled);
    expect(pickDocResponseBase({ writeMode: "create", template: "", current: filled })).toBe(filled);
    const merged = mergeDocResponseTemplate(
      pickDocResponseBase({ writeMode: "create", template: tpl, current: filled }),
      "<<<SLOT (제목 작성)>>>[시험] 결재 초안<<<END_SLOT>>>\n<<<SLOT (본문 작성)>>>문구류 구입 결재입니다.<<<END_SLOT>>>"
    );
    expect(merged).toContain("| 제목 | [시험] 결재 초안 |");
    expect(merged).toContain("| 본문 | 문구류 구입 결재입니다. |");
    expect(merged).not.toContain("옛 제목");
  });
});

describe("바깥 AI 앱이 바꾼 칸 표시(2026-12-22 AI 작업 요청 #DPNVR)", () => {
  test("「SLOT 1.」·굵게·제목·&lt; 꼴도 칸 표시로 읽어 글자가 남지 않는다", () => {
    const answer = "SLOT 1.\n\n관련: 학교 안전사고 및 보건 관리\n\nSLOT 2.\n\n위와 관련하여 발생한 병원비를 집행하고자 합니다.\nEND_SLOT";
    expect(parseDocResponseSlotFills(answer)).toEqual([
      { key: "1", value: "관련: 학교 안전사고 및 보건 관리" },
      { key: "2", value: "위와 관련하여 발생한 병원비를 집행하고자 합니다." },
    ]);
    expect(parseDocResponseSlotFills("**SLOT 1**\n가\n### SLOT 2:\n나\n&lt;&lt;&lt;SLOT 3&gt;&gt;&gt;\n다").map((f) => f.value)).toEqual(["가", "나", "다"]);
    expect(looseSlotMarkers("<<<SLOT 1>>>\n가\n<<<END_SLOT>>>")).toBe("<<<SLOT 1>>>\n가\n<<<END_SLOT>>>");
    // 칸 표시가 아닌 본문 줄은 그대로 둔다.
    expect(looseSlotMarkers("SLOT 머신 이야기를 썼어요. 길게 이어지는 문장입니다. 길게 이어지는 문장입니다.")).not.toContain("<<<");
  });
});
