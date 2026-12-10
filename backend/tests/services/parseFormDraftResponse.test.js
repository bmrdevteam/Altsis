import {
  buildFormDraftDataCatalog,
  compactFormSnapshot,
  FORM_DRAFT_MAX_COLS,
  FORM_DRAFT_MAX_ROWS,
  FORM_DRAFT_TEXT_CHARS,
  normalizeFormDraft,
  parseFormDraftResponse,
} from "../../src/services/formDraft.js";

describe("parseFormDraftResponse", () => {
  test("parses <<<JSON>>> create blocks", () => {
    const parsed = parseFormDraftResponse(`<<<JSON>>>
{
  "writeMode": "create",
  "formType": "timetable",
  "title": "시간표",
  "blocks": [
    { "id": "b1", "type": "paragraph", "data": { "text": "안내" } }
  ]
}
<<<END>>>`);
    expect(parsed.title).toBe("시간표");
    expect(parsed.blocks).toHaveLength(1);
  });
});

describe("normalizeFormDraft", () => {
  test("drops unknown DATA locations", () => {
    const allowed = new Set(["bmr//archive//인적 사항//성명"]);
    const draft = normalizeFormDraft(
      {
        writeMode: "create",
        formType: "print",
        title: "출력",
        blocks: [
          {
            type: "table",
            data: {
              table: [
                [
                  {
                    type: "data",
                    dataText: [
                      { tag: "DATA", location: "bmr//archive//인적 사항//성명" },
                      { tag: "DATA", location: "evil//secret" },
                    ],
                  },
                ],
              ],
            },
          },
        ],
      },
      { formType: "print", allowedLocations: allowed }
    );
    const cell = draft.blocks[0].data.table[0][0];
    expect(cell.dataText).toEqual([
      { tag: "DATA", location: "bmr//archive//인적 사항//성명" },
    ]);
  });

  test("caps table size", () => {
    const row = Array.from({ length: 20 }, () => ({
      type: "paragraph",
      data: { text: "x" },
    }));
    const table = Array.from({ length: 40 }, () => row);
    const draft = normalizeFormDraft(
      {
        formType: "timetable",
        blocks: [{ type: "table", data: { table } }],
      },
      { formType: "timetable" }
    );
    expect(draft.blocks[0].data.table).toHaveLength(FORM_DRAFT_MAX_ROWS);
    expect(draft.blocks[0].data.table[0]).toHaveLength(FORM_DRAFT_MAX_COLS);
  });

  test("keeps allowed cell styles and drops unsafe CSS", () => {
    const draft = normalizeFormDraft(
      {
        formType: "syllabus",
        blocks: [
          {
            type: "table",
            data: {
              table: [
                [
                  {
                    type: "paragraph",
                    data: { text: "헤더" },
                    backgroundColor: "#eef2ff",
                    fontWeight: 700,
                    fontSize: "16px",
                    align: "center",
                    isHeader: true,
                  },
                  {
                    type: "paragraph",
                    data: { text: "위험" },
                    backgroundColor: "url(javascript:alert(1))",
                    fontFamily: "Comic Sans",
                  },
                ],
              ],
            },
          },
        ],
      },
      { formType: "syllabus" }
    );
    const [header, unsafe] = draft.blocks[0].data.table[0];
    expect(header.backgroundColor).toBe("#eef2ff");
    expect(header.fontWeight).toBe(700);
    expect(header.fontSize).toBe("16px");
    expect(header.align).toBe("center");
    expect(header.isHeader).toBe(true);
    expect(unsafe.backgroundColor).toBeUndefined();
    expect(unsafe.fontFamily).toBeUndefined();
  });

  test("clips cell text to FORM_DRAFT_TEXT_CHARS", () => {
    const long = "가".repeat(FORM_DRAFT_TEXT_CHARS + 80);
    const draft = normalizeFormDraft(
      {
        formType: "syllabus",
        blocks: [
          { type: "paragraph", data: { text: long } },
        ],
      },
      { formType: "syllabus" }
    );
    expect(draft.blocks[0].data.text).toHaveLength(FORM_DRAFT_TEXT_CHARS);
  });

  test("refine keeps syllabus input ids and drops unknown blocks", () => {
    const currentBlocks = [
      {
        id: "keep",
        type: "table",
        data: {
          columns: [1],
          table: [
            [{ id: "goal-1", type: "input", name: "목표", data: { text: "" } }],
          ],
        },
      },
    ];
    const draft = normalizeFormDraft(
      {
        writeMode: "refine",
        ops: [
          {
            op: "updateCell",
            blockId: "keep",
            row: 0,
            col: 0,
            patch: { id: "hacked", placeholder: "작성" },
          },
          {
            op: "updateCell",
            blockId: "missing",
            row: 0,
            col: 0,
            patch: { data: { text: "x" } },
          },
        ],
      },
      { formType: "syllabus", writeMode: "refine", currentBlocks }
    );
    expect(draft.writeMode).toBe("refine");
    expect(draft.ops).toHaveLength(1);
    expect(draft.ops[0].patch.id).toBeUndefined();
    expect(draft.ops[0].patch.placeholder).toBe("작성");
  });
});

describe("buildFormDraftDataCatalog", () => {
  test("builds archive and evaluation locations", () => {
    const catalog = buildFormDraftDataCatalog(
      {
        schoolId: "bmr",
        schoolName: "별무리",
        formArchive: [
          {
            label: "인적 사항",
            fields: [
              { label: "성명" },
              { label: "점수", total: true, runningTotal: true },
            ],
          },
        ],
      },
      [
        {
          term: "1학기",
          subjects: { label: ["국어"] },
          formEvaluation: [{ label: "멘토평가", combineBy: "term" }],
        },
      ]
    );
    expect(catalog.allowedLocations.has("bmr//archive//인적 사항//성명")).toBe(
      true
    );
    expect(
      catalog.allowedLocations.has("bmr//archive//인적 사항//점수[합산]")
    ).toBe(true);
    expect(catalog.allowedRepeatBy.has("bmr//evaluation")).toBe(true);
    expect(catalog.allowedLocations.has("bmr//evaluation//1학기/멘토평가")).toBe(
      true
    );
  });
});

describe("compactFormSnapshot", () => {
  test("keeps cell style whitelist and omits block style dump", () => {
    const compact = compactFormSnapshot([
      {
        id: "b1",
        type: "table",
        data: {
          fontSize: "20px",
          table: [
            [
              {
                id: "c1",
                type: "paragraph",
                data: { text: "월" },
                backgroundColor: "#fff",
                fontWeight: 700,
              },
            ],
          ],
        },
      },
    ]);
    expect(compact[0].id).toBe("b1");
    expect(compact[0].table[0][0].id).toBe("c1");
    expect(compact[0].table[0][0].text).toBe("월");
    expect(compact[0].table[0][0].backgroundColor).toBe("#fff");
    expect(compact[0].table[0][0].fontWeight).toBe(700);
    expect(compact[0].data).toBeUndefined();
  });
});

describe("chart blocks", () => {
  const allowedRepeatBy = new Set(["bmr//evaluation", "bmr//archive//출결"]);
  const allowedLocations = new Set([
    "bmr//evaluation//학년도",
    "bmr//evaluation//교과",
    "bmr//evaluation//1쿼터/점수",
    "bmr//evaluation//2쿼터/점수",
    "bmr//evaluation//1쿼터/평가",
    "bmr//archive//출결//결석일수",
    "bmr//archive//출결//결석일수[합산]",
  ]);
  const ctx = { allowedRepeatBy, allowedLocations };

  const chartBlock = (data) => ({ id: "g1", type: "chart", data });

  test("keeps a valid chart on print forms and fills defaults", () => {
    const draft = normalizeFormDraft(
      {
        writeMode: "create",
        blocks: [
          chartBlock({
            chartType: "line",
            title: "쿼터별 점수",
            source: "bmr//evaluation",
            categoryField: "교과",
            series: [
              { field: "1쿼터/점수", label: "1쿼터" },
              "2쿼터/점수",
              { field: "없는필드" },
            ],
            filters: [
              { by: "학년도", operator: "===", value: "2025" },
              { by: "없는필드", value: "x" },
            ],
            palette: "blue",
            min: 0,
            max: 100,
            unit: "점",
          }),
        ],
      },
      { formType: "print", ...ctx }
    );
    expect(draft.blocks).toHaveLength(1);
    const data = draft.blocks[0].data;
    expect(data.chartType).toBe("line");
    expect(data.series).toEqual([
      { field: "1쿼터/점수", label: "1쿼터" },
      { field: "2쿼터/점수" },
    ]);
    expect(data.filters.map((f) => f.by)).toEqual(["학년도"]);
    expect(data).toMatchObject({
      aggregate: "avg",
      sort: "original",
      palette: "blue",
      height: "medium",
      valueLabels: "auto",
      showLegend: true,
      showGrid: true,
      smooth: false,
      showTable: false,
      width: 100,
      unit: "점",
      min: 0,
      max: 100,
    });
  });

  test("drops charts on non-print forms, unknown sources and charts without values", () => {
    const base = {
      source: "bmr//evaluation",
      categoryField: "교과",
      series: [{ field: "1쿼터/점수" }],
    };
    const timetable = normalizeFormDraft(
      { blocks: [chartBlock(base)] },
      { formType: "timetable", ...ctx }
    );
    expect(timetable.blocks).toHaveLength(0);

    const print = normalizeFormDraft(
      {
        blocks: [
          chartBlock({ ...base, source: "bmr//archive//없음" }),
          chartBlock({ ...base, series: [{ field: "없는필드" }] }),
          chartBlock({ ...base, categoryField: "없는필드" }),
          chartBlock({
            ...base,
            source: "bmr//archive//출결",
            categoryField: "결석일수",
            series: [{ field: "결석일수[합산]" }],
          }),
        ],
      },
      { formType: "print", ...ctx }
    );
    expect(print.blocks).toHaveLength(0);
  });

  test("pie keeps only one series and bad enums fall back", () => {
    const draft = normalizeFormDraft(
      {
        blocks: [
          chartBlock({
            chartType: "pie",
            source: "bmr//evaluation",
            categoryField: "1쿼터/평가",
            series: ["1쿼터/점수", "2쿼터/점수"],
            aggregate: "count",
            palette: "rainbow",
            width: 37,
            max: -5,
            min: 10,
          }),
        ],
      },
      { formType: "print", ...ctx }
    );
    const data = draft.blocks[0].data;
    expect(data.series).toHaveLength(1);
    expect(data.aggregate).toBe("count");
    expect(data.palette).toBe("default");
    expect(data.width).toBe(100);
    expect(data.min).toBe(10);
    expect(data.max).toBeUndefined();
  });

  test("refine updateBlockData merges into the chart and re-validates", () => {
    const current = [
      chartBlock({
        chartType: "bar",
        source: "bmr//evaluation",
        categoryField: "교과",
        series: [{ field: "1쿼터/점수" }],
        aggregate: "avg",
      }),
    ];
    const draft = normalizeFormDraft(
      {
        writeMode: "refine",
        ops: [
          {
            op: "updateBlockData",
            blockId: "g1",
            patch: { chartType: "radar", palette: "gray" },
          },
          {
            op: "updateBlockData",
            blockId: "g1",
            patch: { source: "bmr//archive//없음" },
          },
        ],
      },
      { formType: "print", currentBlocks: current, writeMode: "refine", ...ctx }
    );
    expect(draft.ops).toHaveLength(1);
    expect(draft.ops[0].patch).toMatchObject({
      chartType: "radar",
      palette: "gray",
      categoryField: "교과",
      series: [{ field: "1쿼터/점수" }],
    });
  });

  test("snapshot keeps chart settings for refine", () => {
    const snap = compactFormSnapshot([
      chartBlock({ chartType: "bar", source: "bmr//evaluation" }),
    ]);
    expect(snap[0]).toEqual({
      id: "g1",
      type: "chart",
      data: { chartType: "bar", source: "bmr//evaluation" },
    });
  });

  test("catalog explains chart sources", () => {
    const catalog = buildFormDraftDataCatalog(
      { schoolId: "bmr", schoolName: "별무리", formArchive: [] },
      []
    );
    expect(catalog.catalogText).toContain("그래프(chart) source");
  });
});
