import { givenItems, givesMaterial, namesLeftOutOfTable } from "../givenItems.js";

const ask = "상담 시간표 짜 줘.\n- 가온: 월요일만 가능\n- 다온: 화요일 15:00\n- 라온: 수요일만 가능\n- 사랑: 화요일만 가능";
const table = (...cells) => `| 시간 | 월 | 화 |\n|---|---|---|\n${cells.map((cell) => `| 15:00 | ${cell} | |`).join("\n")}`;

describe("사용자가 줄마다 적어 준 것(#2830)", () => {
  test("이름과 내용을 읽고, 값만 있는 줄은 쓸 재료로 세지 않는다", () => {
    expect(givenItems(ask).map((item) => item.name)).toEqual(["가온", "다온", "라온", "사랑"]);
    expect(givesMaterial("세특 써 줘\n- 가온: 가설을 세 번 고치고 오차를 줄임\n- 나린: 모둠 기록 담당, 단위 오류를 찾음")).toBe(true);
    expect(givesMaterial("수행평가 점수 넣어 줘\n- 가온: 85\n- 나린: 92")).toBe(false);
  });

  test("표에서 빠진 이름을 찾는다. 글에서 빠졌다고 적은 것도 빠진 것이다", () => {
    expect(namesLeftOutOfTable(ask, `${table("가온", "사랑", "사랑", "라온")}\n\n- 다온은 이 표에 빠져 있어요.`)).toEqual(["다온"]);
    expect(namesLeftOutOfTable(ask, table("가온", "사랑", "다온", "라온"))).toEqual([]);
  });

  test("표가 없거나 그 이름들의 표가 아니면 보지 않는다", () => {
    expect(namesLeftOutOfTable(ask, "가온은 월요일입니다.")).toEqual([]);
    expect(namesLeftOutOfTable(ask, table("가온"))).toEqual([]);
    expect(namesLeftOutOfTable("시간표 짜 줘", table("가온"))).toEqual([]);
  });
});
