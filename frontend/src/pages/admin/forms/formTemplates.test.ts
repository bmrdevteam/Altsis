import {
  formTabHashOfKind,
  formTemplateApplyData,
  formTemplateKindOfTab,
  formTemplatePreviewRows,
  isFormTemplateKind,
} from "./formTemplates";

describe("종류", () => {
  test("열린 탭의 종류로 시작하고, 전체·보관됨 탭은 시간표다", () => {
    expect(formTemplateKindOfTab("print")).toBe("print");
    expect(formTemplateKindOfTab("syllabus")).toBe("syllabus");
    expect(formTemplateKindOfTab("all")).toBe("timetable");
    expect(formTemplateKindOfTab("archived")).toBe("timetable");
    expect(formTemplateKindOfTab(null)).toBe("timetable");
  });

  test("보드 활동과 옛 종류는 이 화면의 종류가 아니다", () => {
    expect(isFormTemplateKind("print")).toBe(true);
    expect(isFormTemplateKind("boardActivity")).toBe(false);
    expect(isFormTemplateKind("evaluation")).toBe(false);
    expect(isFormTemplateKind(undefined)).toBe(false);
  });

  test("적용한 종류의 탭 주소", () => {
    expect(formTabHashOfKind("print")).toBe("#출력");
  });
});

describe("적용할 때 보내는 값", () => {
  test("출력 양식은 지금 학교의 _id를 함께 보낸다", () => {
    expect(formTemplateApplyData("print", "생활기록부", "school-oid")).toEqual({
      title: "생활기록부",
      school: "school-oid",
    });
  });

  test("시간표·강의계획서는 학교를 보내지 않는다", () => {
    expect(formTemplateApplyData("timetable", "주 5일", "school-oid")).toEqual({
      title: "주 5일",
    });
    expect(formTemplateApplyData("syllabus", "계획서", "school-oid")).toEqual({
      title: "계획서",
    });
  });
});

describe("미리 보기 줄", () => {
  test("글 블록은 글, 표는 칸의 글과 연결한 항목 이름, 그 밖은 블록 종류", () => {
    const rows = formTemplatePreviewRows({
      type: "print",
      title: "생활기록부",
      data: [
        {
          id: "p1",
          type: "paragraph",
          data: { text: "<b>생활기록부</b>&nbsp;" },
        },
        { id: "p2", type: "paragraph", data: { text: "<br>" } },
        {
          id: "t1",
          type: "table",
          data: {
            table: [
              [
                { id: "c1", type: "paragraph", data: { text: "이름" } },
                {
                  id: "c2",
                  type: "data",
                  dataText: [
                    {
                      tag: "DATA",
                      location: "{{schoolId}}//archive//인적사항//이름",
                    },
                  ],
                },
              ],
              [{ id: "c3", type: "input", name: "특기사항" }],
            ],
          },
        },
        { id: "d1", type: "divider", data: {} },
      ],
    });
    expect(rows.map(({ label, meta }) => ({ label, meta }))).toEqual([
      { label: "생활기록부", meta: "텍스트" },
      { label: "이름 · 이름 · 특기사항", meta: "표" },
      { label: "구분선", meta: undefined },
    ]);
    expect(new Set(rows.map((row) => row.key)).size).toBe(rows.length);
  });

  test("긴 글은 줄이고, 본문이 비었거나 모양이 다르면 빈 목록이다", () => {
    const [row] = formTemplatePreviewRows({
      data: [{ id: "p", type: "paragraph", data: { text: "가".repeat(200) } }],
    });
    expect(row.label).toHaveLength(80);
    expect(row.label.endsWith("…")).toBe(true);
    expect(formTemplatePreviewRows({ data: [] })).toEqual([]);
    expect(formTemplatePreviewRows(null)).toEqual([]);
    expect(formTemplatePreviewRows({ data: [null, "x"] })).toEqual([]);
  });
});
