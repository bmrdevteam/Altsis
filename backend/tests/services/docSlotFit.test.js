import { cellShell, fitSlotValue, insideHtmlBlock } from "../../src/services/docSlotFit.js";
import { mergeDocResponseTemplate } from "../../src/services/formResponseSlots.js";

// 2026-12-22: 기안문 표 칸에 넣은 AI 글이 양식 서식(정렬·글꼴)을 지우고 줄바꿈·굵게가 깨졌다.
describe("기안문 칸 값 모양 맞추기", () => {
  const TABLE =
    '<table><tbody><tr><th><p>제목</p></th><td><p style="text-align: left"><span style="font-size: 14px"></span></p></td></tr>' +
    '<tr><th><p>본문</p></th><td><p style="text-align: justify"></p></td></tr></tbody></table>';

  test("빈 HTML 칸은 칸의 단락·글꼴 서식을 남기고 줄마다 같은 서식의 단락으로 넣는다", () => {
    const merged = mergeDocResponseTemplate(
      TABLE,
      "<<<SLOT 제목>>>\n연차 휴가 신청\n<<<END_SLOT>>>\n<<<SLOT 본문>>>\n1. 기간: 12월 24일\n\n2. 사유: **개인 사정**\n<<<END_SLOT>>>"
    );
    expect(merged).toContain('<td><p style="text-align: left"><span style="font-size: 14px">연차 휴가 신청</span></p></td>');
    expect(merged).toContain(
      '<td><p style="text-align: justify">1. 기간: 12월 24일</p><p style="text-align: justify">2. 사유: <strong>개인 사정</strong></p></td>'
    );
    expect(merged).not.toContain("**");
  });

  test("단락이 없는 빈 칸은 <p>로 싼다", () => {
    expect(cellShell("")).toEqual({ open: "<p>", close: "</p>" });
    expect(cellShell('<span style="color: red"></span>')).toEqual({ open: '<p><span style="color: red">', close: "</span></p>" });
  });

  test("HTML 단락 안의 (작성) 칸은 줄을 <br>로 잇고 바깥 서식을 남긴다", () => {
    const src = '<table><tr><td><p style="text-align: center">(본문 작성)</p></td></tr></table>';
    const slot = { start: src.indexOf("(본문"), end: src.indexOf("(본문") + 7, raw: "(본문 작성)" };
    expect(insideHtmlBlock(src, slot.start)).toBe(true);
    expect(fitSlotValue(src, slot, "가. 기간\n나. 장소 & 시간\n### 붙임")).toBe("가. 기간<br>나. 장소 &amp; 시간<br><strong>붙임</strong>");
  });

  test("마크다운 표 칸은 줄을 <br>로 이어 표 줄을 깨지 않는다", () => {
    const src = "| 항목 | 내용 |\n|---|---|\n| 사유 |  |\n";
    const merged = mergeDocResponseTemplate(src, "<<<SLOT 사유>>>\n- 가족 행사\n- 병원 진료\n<<<END_SLOT>>>");
    expect(merged.split("\n")[2]).toContain("- 가족 행사<br>- 병원 진료");
    expect(merged.split("\n")).toHaveLength(4);
  });

  test("칸에 넣는 글 속의 표가 바깥 표를 깨지 않는다(2026-12-26 스킬 6차)", () => {
    const value = "4. 구입 내역\n| 품목 | 수량 |\n| :--- | :--- |\n| 비커 | 20개 |\n| 알코올램프 | 10개 |\n끝.";
    const md = "| 본문 |\n|---|\n| (작성) |\n";
    expect(fitSlotValue(md, { start: md.indexOf("(작성)"), raw: "(작성)" }, value)).toBe(
      "4. 구입 내역<br>- 비커: 20개<br>- 알코올램프: 10개<br>끝."
    );
    expect(fitSlotValue(md, { start: md.indexOf("(작성)"), raw: "(작성)" }, "| 품목 | 수량 | 금액 |\n|---|---|---|\n| 비커 | 20개 | 60,000원 |")).toBe("- 품목: 비커, 수량: 20개, 금액: 60,000원");
    const html = fitSlotValue("<table><tr><td></td></tr></table>", { start: 15, raw: "", cell: "html" }, value);
    expect(html).toMatch(/^<p>4\. 구입 내역<\/p><table>.*비커.*<\/table><p>끝\.<\/p>$/);
    expect(html).not.toContain("|");
  });

  test("마크다운 본문의 (작성) 칸은 글 그대로 넣는다", () => {
    const src = "## 기안\n\n(본문 작성)\n";
    const slot = { start: src.indexOf("(본문"), end: src.indexOf("(본문") + 7, raw: "(본문 작성)" };
    expect(fitSlotValue(src, slot, "1. 목적\n2. **내용**")).toBe("1. 목적\n2. **내용**");
  });

  test("이미 HTML로 쓴 값은 다시 바꾸지 않는다(다듬기에서 읽은 지금 값을 다시 넣을 때)", () => {
    const src = '<table><tr><td><p>(작성)</p></td></tr></table>';
    const slot = { start: src.indexOf("(작성)"), end: src.indexOf("(작성)") + 4, raw: "(작성)" };
    expect(fitSlotValue(src, slot, "가. 기간<br><strong>붙임</strong>")).toBe("가. 기간<br><strong>붙임</strong>");
  });
});
