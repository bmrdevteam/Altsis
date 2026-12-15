import { cellReadText, formAnswerFields, formBlocksReadText, tableReadLines } from "utils/alterFormBlocks";
import type { CellData, EditorBlock } from "editor/types";

const p = (text: string, extra: Partial<CellData> = {}): CellData => ({ id: text, type: "paragraph", data: { text }, ...extra });

describe("alterFormBlocks (#1230)", () => {
  it("reads labels, data cells and input cells as the screen shows them", () => {
    const row: CellData[] = [
      p("성명", { isHeader: true }),
      { id: "a", type: "input", name: "성명" },
      p("학년/반"),
      { id: "b", type: "data", dataText: [{ tag: "DATA", location: "학생/학년" }, "학년 ", { tag: "DATA", location: "반" }] },
    ];
    expect(tableReadLines([row])).toEqual(["   1행: 성명(머리) | [입력: 성명] | 학년/반 | {학년}학년 {반}"]);
    expect(cellReadText({ id: "s", type: "select", options: [{ id: "1", text: "상", value: "상" }, { id: "2", text: "하", value: "하" }] })).toBe("[선택 (상/하)]");
    expect(cellReadText(p(""))).toBe("(빈칸)");
  });

  it("skips cells covered by a merge, like the rendered table", () => {
    const table: CellData[][] = [
      [p("항목", { colSpan: 2 }), p("숨김"), p("성취도")],
      [p("수행평가"), { id: "x", type: "input" }, { id: "y", type: "input" }],
    ];
    expect(tableReadLines(table)).toEqual(["   1행: 항목 | 성취도", "   2행: 수행평가 | [입력] | [입력]"]);
  });

  it("keeps whole notes and says where it cut when over budget", () => {
    const note = "※ 배점·획득 점수·성취도는 제공된 평가 데이터 카탈로그에 해당 항목이 없어 담당 교사가 확인 후 작성합니다.";
    const blocks: EditorBlock[] = [
      { id: "1", type: "paragraph", data: { text: `<b>${note}</b>` } },
      { id: "2", type: "table", data: { columns: [1, 1], table: [[p("a"), p("b")]] } },
      { id: "3", type: "paragraph", data: { text: "x".repeat(500) } },
    ];
    const all = formBlocksReadText(blocks, 9000);
    expect(all.text).toContain(`1. 글: ${note}`);
    expect(all.text).toContain("2. 표 1행 × 2열\n   1행: a | b");
    expect(all.cut).toBe("");
    const cut = formBlocksReadText(blocks, 200);
    expect(cut.shown).toBe(2);
    expect(cut.cut).toContain("3~3번 블록");
  });
});

describe("그래프 블록(#1230 반영)", () => {
  it("chart 블록은 제목·종류·항목·값 칸을 읽는다", () => {
    const { text } = formBlocksReadText(
      [{ id: "c", type: "chart", data: { title: "출석률", chartType: "bar", categoryField: "반", series: [{ field: "비율" }] } } as any],
      1000
    );
    expect(text).toBe("1. 그래프 bar 출석률 (항목 반 / 값 비율)");
  });
});

describe("질문(답하는 칸) 목록(#1271)", () => {
  it("안내 글·표는 빼고 입력 칸을 화면 순서·문구대로 모은다", () => {
    const blocks = [
      { id: "p", type: "paragraph", data: { text: "신청 안내입니다. 아래를 채워 주세요." } },
      {
        id: "t",
        type: "table",
        data: {
          table: [
            [{ type: "paragraph", data: { text: "이름" } }, { type: "input", name: "" }],
            [{ type: "paragraph", data: { text: "희망 날짜" } }, { type: "input", name: "" }],
            [{ type: "paragraph", data: { text: "연락처" } }, { type: "input", name: "전화" }],
          ],
        },
      },
      { id: "tt", type: "timetable", data: {} },
    ] as any;
    expect(formAnswerFields(blocks)).toEqual(["이름(입력)", "희망 날짜(입력)", "전화(입력)", "시간표에서 고르기(시간표)"]);
  });

  it("왼쪽 글이 없으면 첫 행 같은 열 글을 쓴다", () => {
    const blocks = [
      {
        id: "t",
        type: "table",
        data: { table: [[{ type: "paragraph", data: { text: "비고" } }], [{ type: "input", name: "" }]] },
      },
    ] as any;
    expect(formAnswerFields(blocks)).toEqual(["비고(입력)"]);
  });

  it("시간 칸은 행 머리일 뿐 질문이 아니고, 격자는 「행 · 열」에 표 제목을 붙인다(#1271 재검증)", () => {
    const head = (text: string) => ({ type: "paragraph", data: { text } });
    const box = () => ({ type: "checkbox", name: "" });
    const blocks = [
      {
        id: "t",
        type: "table",
        data: {
          table: [
            [{ ...head("가능한 일정 선택"), colSpan: 3 }, null, null],
            [head("시간"), head("월"), head("화")],
            [{ type: "time", data: { text: "09:00" } }, box(), box()],
            [{ type: "timeRange", timeRangeDisplayText: "오후1" }, box(), box()],
          ],
        },
      },
    ] as any;
    expect(formAnswerFields(blocks)).toEqual([
      "가능한 일정 선택 — 09:00 · 월(체크)",
      "가능한 일정 선택 — 09:00 · 화(체크)",
      "가능한 일정 선택 — 오후1 · 월(체크)",
      "가능한 일정 선택 — 오후1 · 화(체크)",
    ]);
    expect(cellReadText({ type: "time", data: { text: "09:00" } } as any)).toBe("[시간: 09:00]");
  });
});
