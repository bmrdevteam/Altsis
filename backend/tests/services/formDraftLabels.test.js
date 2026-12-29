import { formDraftProblems, formRepairRequest, formDraftTypeRules, headerColumnMismatches, unlabeledFormCells } from "../../src/services/formDraft.js";

const p = (text) => ({ type: "paragraph", data: { text } });
const input = (extra = {}) => ({ type: "input", data: { text: "" }, ...extra });
const check = () => ({ type: "checkbox", data: { text: "" } });

describe("양식 초안의 이름 없는 입력 칸(2026-12-11 실측: 주간 학습 계획서 '작성 정보' 줄)", () => {
  test("왼쪽 이름 칸·위 머리 칸·placeholder가 없는 칸만 찾는다", () => {
    const draft = {
      writeMode: "create",
      blocks: [
        { id: "b1", type: "table", data: { table: [[p("작성 정보"), input(), input(), input()]] } },
        {
          id: "b2",
          type: "table",
          data: { table: [[p("이름"), input(), p("주차"), input(), input({ placeholder: "날짜" })]] },
        },
        {
          id: "b3",
          type: "table",
          data: { table: [[p(""), p("월"), p("화")], [p("1교시"), check(), check()], [p("2교시"), check(), check()]] },
        },
      ],
    };
    expect(unlabeledFormCells(draft)).toEqual([
      { blockId: "b1", row: 1, col: 3, rowLabel: "작성 정보" },
      { blockId: "b1", row: 1, col: 4, rowLabel: "작성 정보" },
    ]);
    expect(formRepairRequest(draft)).toMatch(/b1 1행 3열/);
  });

  test("다듬기 결과와 문제없는 양식은 고쳐 쓰지 않는다", () => {
    expect(unlabeledFormCells({ writeMode: "refine", ops: [] })).toEqual([]);
    expect(formRepairRequest({ writeMode: "create", blocks: [{ id: "b", type: "paragraph", data: { text: "안내" } }] })).toBe("");
  });

  test("주간 양식에 작성자·주차 칸이 없거나, 안내문이 체크하라는데 체크 칸이 없으면 찾는다(2026-12-11 실측)", () => {
    const weekly = {
      writeMode: "create",
      title: "주간 학습 계획서",
      blocks: [
        { id: "g", type: "paragraph", data: { text: "요일별 칸에 할 일을 적고, 마치면 체크하세요." } },
        { id: "t", type: "table", data: { table: [[p("계획"), p("월")], [p("계획 1"), input()]] } },
      ],
    };
    expect(formDraftProblems(weekly).map((x) => x.kind)).toEqual(["who", "when", "guide"]);
    expect(formRepairRequest(weekly)).toContain("이름·학번");

    const fixed = {
      ...weekly,
      blocks: [
        ...weekly.blocks,
        { id: "w", type: "table", data: { table: [[p("이름"), input(), p("주차"), input()], [p("완료"), check(), p(""), p("")]] } },
      ],
    };
    expect(formDraftProblems(fixed)).toEqual([]);
  });

  test("이름 대신 별칭·기호를 적게 한 칸은 작성자 칸이 아니다(2026-12-11 4차 측정)", () => {
    const alias = {
      writeMode: "create",
      title: "주간 학습 계획서",
      blocks: [
        { id: "t", type: "table", data: { table: [[p("작성자 확인용 별칭·기호"), input(), p("주차"), input()]] } },
      ],
    };
    expect(formDraftProblems(alias).map((x) => x.kind)).toEqual(["who"]);
    const named = { ...alias, blocks: [{ id: "t", type: "table", data: { table: [[p("이름(학번)"), input(), p("주차"), input()]] } }] };
    expect(formDraftProblems(named)).toEqual([]);
  });

  test("되풀이 양식이 아니면 작성자·기간 칸을 요구하지 않는다", () => {
    const once = { writeMode: "create", title: "체험학습 동의서", blocks: [{ id: "t", type: "table", data: { table: [[p("동의 여부"), check()]] } }] };
    expect(formDraftProblems(once)).toEqual([]);
  });

  test("머리가 채우는 열인데 글이 들어 엉켰거나 빈 글 칸이면 찾는다(2026-12-11 9차 측정: 점검 표)", () => {
    const tangledDraft = {
      writeMode: "create",
      formType: "timetable",
      title: "주간 학습 계획서",
      blocks: [
        { id: "who", type: "table", data: { table: [[p("이름"), input(), p("주차"), input()]] } },
        {
          id: "chk",
          type: "table",
          data: {
            table: [
              [p("점검 항목"), p("기록"), p("완료"), p("표시")],
              [p("숙제 마치기"), p(""), p("계획한 학습 시간 점검"), check()],
              [p("독서 30분"), input(), p("학습 자료와 준비물 확인"), check()],
              [p("2주차"), p(""), p(""), p("")],
            ],
          },
        },
      ],
    };
    expect(headerColumnMismatches(tangledDraft)).toEqual([
      { blockId: "chk", row: 2, col: 2, header: "기록", kind: "blank" },
      { blockId: "chk", row: 2, col: 3, header: "완료", kind: "tangled" },
      { blockId: "chk", row: 3, col: 3, header: "완료", kind: "tangled" },
    ]);
    expect(formDraftProblems(tangledDraft).map((x) => x.kind)).toEqual(["tangled", "blank"]);
    expect(formRepairRequest(tangledDraft)).toContain("표를 나누고");

    const clean = {
      ...tangledDraft,
      blocks: [
        tangledDraft.blocks[0],
        {
          id: "chk",
          type: "table",
          data: { table: [[p("점검 항목"), p("기록"), p("완료")], [p("숙제 마치기"), input(), check()], [p("독서 30분"), input(), check()]] },
        },
      ],
    };
    expect(formDraftProblems(clean)).toEqual([]);
  });

  test("요일 머리 표의 빈 칸과 종이 출력 양식의 빈 칸은 문제가 아니다", () => {
    const grid = {
      writeMode: "create",
      formType: "timetable",
      blocks: [{ id: "g", type: "table", data: { table: [[p(""), p("월"), p("화")], [p("점심"), p(""), p("")], [p("1교시"), check(), check()]] } }],
    };
    expect(headerColumnMismatches(grid)).toEqual([]);
    const paper = {
      writeMode: "create",
      formType: "print",
      blocks: [{ id: "x", type: "table", data: { table: [[p("항목"), p("확인")], [p("출석"), p("")]] } }],
    };
    expect(headerColumnMismatches(paper)).toEqual([]);
  });

  test("양식 규칙은 글 칸이 고정 글이고 한 표에 한 목록만 둔다고 알린다", () => {
    expect(formDraftTypeRules("timetable")).toContain("paragraph 칸은 화면에서 고정 글");
    expect(formDraftTypeRules("syllabus")).toContain("한 표에는 한 목록만");
    expect(formDraftTypeRules("print")).not.toContain("한 표에는 한 목록만");
  });
});
