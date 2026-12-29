import { wrongListSums } from "../listSums.js";

test("늘어놓은 수의 합이 적힌 합계와 다르면 찾는다", () => {
  const line = "- 구성: 응급처치 5차시, 마음 건강 4차시, 약물 3차시, 성교육 4차시, 영양 2차시 (합계 17차시)";
  expect(wrongListSums(line)).toEqual([{ line, said: 17, sum: 18 }]);
  expect(wrongListSums(line.replace("영양 2", "영양 1"))).toEqual([]);
  expect(wrongListSums("인쇄 1,200원, 간식 3,000원, 상품 800원, 합계 6,000원")[0].sum).toBe(5000);
});

test("셈으로 읽을 수 없는 줄은 건드리지 않는다", () => {
  for (const line of [
    "1학년 47명, 2학년 52명, 3학년 51명, 모두 148명", // 이름에 수가 있으면 나누지 않는다
    "| 응급 5차시 | 약물 3차시 | 영양 2차시 | 합계 17차시 |",
    "2월 3일 상담, 총 2시간",
    "교사 3명, 학생 20명, 버스 2대, 모두 5만 원",
    "모두 17차시",
  ]) expect(wrongListSums(line)).toEqual([]);
});
