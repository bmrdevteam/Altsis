/**
 * 꾸러미 맞추기 변환기(#2808): 본문에서 맞출 이름(학기·학년·교과)을 찾고, 고른 대로 바꿔 쓴다. DB 없이 본다.
 * 가장 중요한 시험은 「맞출 것이 없거나 고르지 않으면 본문이 그대로다」와 「원본을 고치지 않는다」다.
 */
import { MATCH_KINDS, matchPack, packNames } from "../../src/services/templateConverter/packMatch.js";

const cell = (location) => ({ id: "c", type: "data", dataText: [{ tag: "DATA", location }, "점"] });
const S = "{{schoolId}}";

const pack = () => ({
  pack: "[시험] 맞추기",
  language: "ko",
  version: 1,
  formArchive: [
    {
      label: "학적 등록",
      dataType: "array",
      fields: [
        { label: "학년", type: "select", options: ["1학년", "2학년", "3학년"] },
        { label: "학기", type: "select", options: ["1학기", "2학기"] },
        { label: "교과", type: "select", options: ["국어", "수학"] },
        { label: "구분", type: "select", options: ["1학년", "국어", "1학기"] },
      ],
    },
  ],
  formEvaluation: [{ label: "점수", type: "input-number", options: ["1학기"], combineBy: "term", authOption: "editByTeacher" }],
  forms: [
    {
      type: "print",
      title: "[시험] 성적표",
      data: [
        { id: "p0", type: "paragraph", data: { text: "1학기 성적 / 1학년" } },
        // 평가를 도는 표
        {
          id: "b1",
          type: "table",
          data: {
            columns: [1, 1, 1, 1],
            dataRepeat: { by: `${S}//evaluation`, index: 0 },
            dataFilter: [
              { key: "f1", by: "학년", operator: "===", value: "1학년" },
              { key: "f2", by: "교과", operator: "!==", value: "국어" },
              { key: "f3", by: "1학기/점수", operator: "notEmpty", value: "" },
              { key: "f4", by: "학년도", operator: "===", value: "2031학년도" },
              { key: "f5", by: "2학기/평가", operator: "===", value: "A" },
            ],
            dataOrFilter: [{ key: "o1", by: "과목", operator: "===", value: "문학" }],
            dataCellFilter: [{ key: "c1", by: "학년", operator: "===", value: "2학년", cell: "1학기/점수" }],
            dataOrder: [
              { key: "s1", by: "교과", priority: "국어/수학/영어", order: "asc" },
              { key: "s2", by: "1학기/단위수", priority: "", order: "desc" },
            ],
            table: [[cell(`${S}//evaluation//교과`), cell(`${S}//evaluation//1학기/점수`), cell(`${S}//evaluation//2학기/단위수`), cell(`${S}//evaluation//연도별/멘토평가`)]],
          },
        },
        // 기록을 도는 표, 반복하지 않는 표
        {
          id: "b2",
          type: "table",
          data: {
            columns: [1, 1],
            dataRepeat: { by: `${S}//archive//학적 등록`, index: 0 },
            dataFilter: [
              { key: "g1", by: "학년", operator: "===", value: "3학년" },
              { key: "g2", by: "학기", operator: "===", value: "2학기" },
              { key: "g3", by: "구분", operator: "===", value: "1학년" },
            ],
            table: [[cell(`${S}//archive//학적 등록//학년`), cell(`${S}//archive//학적 등록//1학기/메모`)]],
          },
        },
        { id: "b3", type: "table", data: { columns: [1], table: [[cell(`${S}//evaluation//1학기/평가`)]] } },
        { id: "b4", type: "chart", data: { source: `${S}//evaluation`, categoryField: "교과", series: [{ field: "1학기/점수" }, { field: "연도별/점수" }], filters: [{ key: "h1", by: "학년", operator: "===", value: "1학년" }] } },
      ],
    },
    { type: "syllabus", title: "[시험] 계획서", data: [{ id: "s1", type: "table", data: { columns: [1], dataFilter: [{ by: "학년", value: "1학년" }], table: [[{ id: "g", type: "select", options: [{ value: "1학년" }] }]] } }] },
  ],
});

const choice = (pairs) => Object.fromEntries(Object.entries(pairs).map(([kind, map]) => [kind, new Map(Object.entries(map))]));
const print = (portable) => portable.forms[0].data;

describe("맞출 이름 찾기", () => {
  test("학기는 평가 열쇠의 앞 조각과 「학기」 칸에서, 학년·교과는 조건값·정렬 순서·기록 양식 선택지에서 찾는다", () => {
    expect(MATCH_KINDS).toEqual(["term", "grade", "subject"]);
    expect(packNames(pack())).toEqual({
      term: ["1학기", "2학기"],
      grade: ["1학년", "2학년", "3학년"],
      subject: ["국어", "수학", "문학", "영어"],
    });
  });

  test("이름이 아닌 글자는 세지 않는다: 연도별, 학년도, 본문 글, 평가 항목의 선택지, 다른 칸의 선택지, 강의계획서", () => {
    const names = JSON.stringify(packNames(pack()));
    expect(names).not.toMatch(/연도별|2031학년도|성적|"A"|멘토평가/);
    const other = pack();
    other.formArchive[0].fields = [{ label: "구분", type: "select", options: ["1학년"] }];
    other.forms = [other.forms[1]];
    expect(packNames(other)).toEqual({ term: [], grade: [], subject: [] });
  });

  test("틀린 모양의 본문에도 던지지 않는다(검사는 변환기의 받기가 한다)", () => {
    for (const broken of [null, "pack", {}, { formArchive: "x", forms: [null, { type: "print" }, { type: "print", data: [null, { data: null }, { type: "table", data: { dataFilter: [null, { by: 3, value: "x" }], dataOrder: "x", dataRepeat: "x" } }] }] }]) {
      expect(packNames(broken)).toEqual({ term: [], grade: [], subject: [] });
    }
  });
});

describe("바꿔 쓰기", () => {
  test("고르지 않았거나 같은 이름·빈 글자만 골랐으면 받은 본문을 그대로 돌려준다", () => {
    const source = pack();
    expect(matchPack(source)).toBe(source);
    expect(matchPack(source, {})).toBe(source);
    expect(matchPack(source, choice({ term: { "1학기": "", "2학기": "2학기" }, grade: {} }))).toBe(source);
  });

  test("원본을 고치지 않는다", () => {
    const source = pack();
    const before = JSON.stringify(source);
    const matched = matchPack(source, choice({ term: { "1학기": "1쿼터" }, grade: { "1학년": "7학년" }, subject: { 국어: "언어" } }));
    expect(matched).not.toBe(source);
    expect(JSON.stringify(source)).toBe(before);
  });

  test("학기: 자료 칸 경로와 평가를 도는 표·그래프의 열 이름이 받는 학교의 학기를 가리킨다", () => {
    const matched = print(matchPack(pack(), choice({ term: { "1학기": "1쿼터" } })));
    const [, evaluation, archive, single, chart] = matched;
    expect(evaluation.data.table[0].map((one) => one.dataText[0].location)).toEqual([`${S}//evaluation//교과`, `${S}//evaluation//1쿼터/점수`, `${S}//evaluation//2학기/단위수`, `${S}//evaluation//연도별/멘토평가`]);
    expect(evaluation.data.dataFilter.map((filter) => filter.by)).toEqual(["학년", "교과", "1쿼터/점수", "학년도", "2학기/평가"]);
    expect(evaluation.data.dataCellFilter[0]).toEqual({ key: "c1", by: "학년", operator: "===", value: "2학년", cell: "1쿼터/점수" });
    expect(evaluation.data.dataOrder.map((order) => order.by)).toEqual(["교과", "1쿼터/단위수"]);
    expect(evaluation.data.dataRepeat).toEqual({ by: `${S}//evaluation`, index: 0 });
    expect(single.data.table[0][0].dataText).toEqual([{ tag: "DATA", location: `${S}//evaluation//1쿼터/평가` }, "점"]);
    expect(chart.data).toMatchObject({ source: `${S}//evaluation`, categoryField: "교과", series: [{ field: "1쿼터/점수" }, { field: "연도별/점수" }] });
    // 기록 칸의 이름에 든 「1학기/」는 학기가 아니다. 기록을 도는 표의 「학기」 조건값만 바뀐다.
    expect(archive.data.table[0][1].dataText[0].location).toBe(`${S}//archive//학적 등록//1학기/메모`);
    expect(matched[0].data.text).toBe("1학기 성적 / 1학년");
  });

  test("학년·교과: 조건값과 정렬 순서가 바뀌고, 다른 종류의 값·다른 칸의 값은 그대로다", () => {
    const matched = print(matchPack(pack(), choice({ term: { "2학기": "2쿼터" }, grade: { "1학년": "7학년", "3학년": "9학년" }, subject: { 국어: "언어", 문학: "글쓰기" } })));
    const [, evaluation, archive, , chart] = matched;
    expect(evaluation.data.dataFilter.map((filter) => `${filter.by}=${filter.value}`)).toEqual(["학년=7학년", "교과=언어", "1학기/점수=", "학년도=2031학년도", "2쿼터/평가=A"]);
    expect(evaluation.data.dataOrFilter[0].value).toBe("글쓰기");
    expect(evaluation.data.dataOrder[0].priority).toBe("언어/수학/영어");
    expect(archive.data.dataFilter.map((filter) => `${filter.by}=${filter.value}`)).toEqual(["학년=9학년", "학기=2쿼터", "구분=1학년"]);
    expect(chart.data.filters[0].value).toBe("7학년");
  });

  test("기록 양식의 선택지도 같은 맞추기를 따른다. 바꾼 뒤 겹치는 선택지는 하나만 남는다", () => {
    const matched = matchPack(pack(), choice({ term: { "1학기": "1쿼터" }, grade: { "1학년": "7학년", "2학년": "7학년" }, subject: { 수학: "셈" } }));
    expect(matched.formArchive[0].fields.map((field) => field.options)).toEqual([["7학년", "3학년"], ["1쿼터", "2학기"], ["국어", "셈"], ["1학년", "국어", "1학기"]]);
    // 평가 항목과 강의계획서는 맞추지 않는다.
    expect(matched.formEvaluation).toEqual(pack().formEvaluation);
    expect(matched.forms[1]).toEqual(pack().forms[1]);
  });
});
