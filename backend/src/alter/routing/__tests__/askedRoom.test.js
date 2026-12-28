import { askedPages, askedSeats, pagesMiss, seatsMiss } from "../rules/askedRoom.js";

test("발표 전체의 쪽 수와 비워 둘 사람 자리를 읽어 센다", () => {
  expect([askedPages("고쳐서 일곱 장으로 맞춰 줘"), askedPages("8쪽짜리로 만들어 줘")]).toEqual([7, 8]);
  for (const text of ["끝에 한 장 넣어 줘", "3쪽을 고쳐 줘", "3쪽 그림을 2쪽으로 옮겨 줘", "발표 만들어 줘"]) expect(askedPages(text)).toBe(0);
  expect(pagesMiss("일곱 장으로", 7)).toBe("");
  expect(pagesMiss("일곱 장으로", 8)).toContain("꼭 7쪽");
  const said = "학생 세 명 자리는 비워 두고 합계도 넣어 줘";
  expect([askedSeats(said), askedSeats("학생 세 명 점수를 넣어 줘")]).toEqual([3, 0]);
  const page = (n) => [{ name: "점수", rows: [["만점", 5], ...Array.from({ length: n }, () => [null, "=B2"])] }];
  expect(seatsMiss(said, page(3))).toEqual([]);
  expect(seatsMiss(said, page(4))).toHaveLength(1);
});
