import { askedDeltas, oneWayAsBoth, wrongDeltas, tripSumsNote } from "../askedCounts.js";

const table = (know, get, use) =>
  ["| 문항 | 영역 | 배점 |", "|---|---|---|", ...[["지식", know], ["이해", get], ["적용", use]].flatMap(([name, n]) => Array.from({ length: n }, (_, i) => `| ${i + 1} | ${name} | 4점 |`))].join("\n");

test("더하고 빼라는 문항 수를 읽는다", () => {
  expect(askedDeltas("이해 2문항을 빼고 지식 1문항, 적용 1문항을 더 넣자. 번호랑 합계도 다시.")).toEqual([
    { label: "이해", delta: -2 },
    { label: "지식", delta: 1 },
    { label: "적용", delta: 1 },
  ]);
  expect(askedDeltas("지식 3문항을 빼고 적용 2문항을 늘려 줘. 100점은 그대로지?")).toEqual([{ label: "지식", delta: -3 }, { label: "적용", delta: 2 }]);
  for (const text of ["지식 10문항 4점씩, 이해 6문항 5점씩", "적용을 2문항으로 줄여 줘", "합계도 다시", "서술형 3문항 만들어 줘"]) expect(askedDeltas(text)).toEqual([]);
});

test("말한 수와 다르게 바뀐 갈래만 알린다", () => {
  const request = "이해 2문항을 빼고 지식 1문항, 적용 1문항을 더 넣자.";
  expect(wrongDeltas({ request, before: table(7, 6, 7), after: table(8, 4, 8) })).toEqual([]);
  expect(wrongDeltas({ request, before: table(7, 6, 7), after: table(9, 2, 9) })).toHaveLength(3);
  expect(wrongDeltas({ request, before: "", after: table(9, 2, 9) })).toEqual([]);
});

test("편도 값을 왕복으로 적은 줄을 찾는다", () => {
  const request = "열차 편도 38,600원 왕복, 숙박 하룻밤 70,000원";
  expect(oneWayAsBoth({ request, after: "| 열차 왕복 | 38,600원 | 1회 | 38,600원 |" })).toHaveLength(1);
  expect(oneWayAsBoth({ request, after: "| 열차 왕복 | 38,600원 | 2회 | 77,200원 |" })).toEqual([]);
  expect(oneWayAsBoth({ request: "열차 왕복 38,600원", after: "열차 왕복 38,600원" })).toEqual([]);
});

describe("tripSumsNote: 쓰기 전에 주는 출장비 셈", () => {
  const ask = "2월 17일(수)~19일(금) 2박 3일. 열차 편도 38,600원 왕복, 숙박 하룻밤 70,000원, 밥값 하루 25,000원씩 사흘.";
  test("왕복·숙박·식비를 셈해 적고 되묻지 말라고 한다", () => {
    const note = tripSumsNote(ask);
    for (const part of ["77,200원", "140,000원", "75,000원", "되묻지"]) expect(note).toContain(part);
  });
  test("편도만이거나 출장비가 아니면 붙지 않는다", () => {
    expect(tripSumsNote("열차 편도 38,600원")).toBe("");
    expect(tripSumsNote("1박 2일, 숙박 하룻밤 70,000원")).toBe("");
    expect(tripSumsNote("회의록 써 줘")).toBe("");
  });
});
