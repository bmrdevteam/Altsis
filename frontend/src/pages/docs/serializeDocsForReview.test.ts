import { serializeDocsForReview } from "./serializeDocsForReview";

const schoolId = "school-a";

const dbData = {
  [schoolId]: {
    archive: {
      인적사항: { 성명: "권시은", 성별: "여", 주민번호: "숨김값" },
      출결사항: { "1학년/결석": 0 },
    },
    evaluation: [
      {
        학년도: "2024",
        학년: "10",
        교과: "국어",
        과목: "문학",
        "1학기/성취도": "A",
        "1학기/자기평가": "화면에 없는 자기평가",
      },
    ],
  },
};

const formShowingOnlyVisibleFields = {
  title: "학교생활세부사항기록부",
  data: [
    {
      type: "table",
      data: {
        table: [
          [
            {
              type: "data",
              dataText: [
                {
                  tag: "DATA",
                  location: `${schoolId}//archive//인적사항//성명`,
                },
              ],
            },
            {
              type: "data",
              dataText: [
                {
                  tag: "DATA",
                  location: `${schoolId}//archive//인적사항//성별`,
                },
              ],
            },
          ],
        ],
      },
    },
    {
      type: "table",
      data: {
        dataRepeat: { by: `${schoolId}//evaluation`, max: 10 },
        table: [
          [
            {
              type: "data",
              dataText: [
                { tag: "DATA", location: `${schoolId}//evaluation//학년도` },
              ],
            },
            {
              type: "data",
              dataText: [
                {
                  tag: "DATA",
                  location: `${schoolId}//evaluation//1학기/성취도`,
                },
              ],
            },
          ],
        ],
      },
    },
  ],
};

describe("serializeDocsForReview", () => {
  test("only serializes fields bound in the selected form", () => {
    const snap = serializeDocsForReview({
      formTitle: "학교생활세부사항기록부",
      studentLabel: "권시은 · 12학년",
      formData: formShowingOnlyVisibleFields,
      dbData,
    });

    expect(snap.title).toContain("학교생활세부사항기록부");
    expect(snap.content).toContain("성명: 권시은");
    expect(snap.content).toContain("성별: 여");
    expect(snap.content).toContain("1학기/성취도: A");
    expect(snap.content).not.toContain("주민번호");
    expect(snap.content).not.toContain("자기평가");
    expect(snap.content).not.toContain("화면에 없는");
  });

  test("applies evaluation row filters from the form", () => {
    const formWithFilter = {
      data: [
        {
          type: "table",
          data: {
            dataRepeat: { by: `${schoolId}//evaluation` },
            dataFilter: [{ by: "과목", operator: "===", value: "문학" }],
            table: [
              [
                {
                  type: "data",
                  dataText: [
                    {
                      tag: "DATA",
                      location: `${schoolId}//evaluation//1학기/성취도`,
                    },
                  ],
                },
              ],
            ],
          },
        },
      ],
    };
    const snap = serializeDocsForReview({
      formTitle: "문서",
      formData: formWithFilter,
      dbData: {
        [schoolId]: {
          archive: {},
          evaluation: [
            {
              학년도: "2024",
              과목: "문학",
              "1학기/성취도": "A",
              "1학기/자기평가": "숨김",
            },
            {
              학년도: "2024",
              과목: "수학",
              "1학기/성취도": "B",
              "1학기/자기평가": "숨김2",
            },
          ],
        },
      },
    });
    expect(snap.content).toContain("1학기/성취도: A");
    expect(snap.content).not.toContain("1학기/성취도: B");
    expect(snap.content).not.toContain("자기평가");
  });

  test("handles missing form template without dumping full db", () => {
    const snap = serializeDocsForReview({
      formTitle: "문서",
      dbData,
    });
    expect(snap.content).toContain("인쇄 양식이 없어");
    expect(snap.content).not.toContain("자기평가");
    expect(snap.content).not.toContain("성명: 권시은");
  });

  describe("학교가 AI에 보내지 않기로 한 기록 항목", () => {
    const cell = (location: string) => ({ type: "data", dataText: [{ tag: "DATA", location }] });
    const form = {
      data: [
        { type: "table", data: { table: [[cell(`${schoolId}//archive//인적사항//성명`), cell(`${schoolId}//archive//건강//병력`)]] } },
        { type: "table", data: { dataRepeat: { by: `${schoolId}//archive//상담 기록` }, table: [[cell(`${schoolId}//archive//상담 기록//내용`)]] } },
        { type: "table", data: { dataRepeat: { by: `${schoolId}//archive//독서` }, table: [[cell(`${schoolId}//archive//독서//책`)]] } },
      ],
    };
    const records = {
      [schoolId]: {
        archive: { 인적사항: { 성명: "권시은" }, 건강: { 병력: "천식" }, "상담 기록": [{ 내용: "가정 형편" }], 독서: [{ 책: "데미안" }] },
      },
    };

    test("한 칸과 반복 표 모두 값은 빼고 이름만 알린다", () => {
      const snap = serializeDocsForReview({ formData: form, dbData: records, keptLabels: ["상담 기록", "건강"] });
      expect(snap.content).not.toMatch(/천식|가정 형편/);
      expect(snap.content).toMatch(/「건강」, 「상담 기록」: 학교가 AI에 보내지 않기로 한/);
      expect(snap.content).toMatch(/성명: 권시은[\s\S]*책: 데미안/);
      expect(snap.fieldNames.join()).not.toMatch(/병력|상담/);
      expect(snap.archiveLabels).toEqual(["인적사항", "독서"]);
    });

    test("막은 항목이 없으면 모두 싣고 이름을 알린다", () => {
      const snap = serializeDocsForReview({ formData: form, dbData: records });
      expect(snap.content).toMatch(/천식[\s\S]*가정 형편/);
      expect(snap.content).not.toContain("보내지 않기로");
      expect(snap.archiveLabels).toEqual(["인적사항", "건강", "상담 기록", "독서"]);
    });
  });
});
