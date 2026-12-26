import { wrongKeys } from "../keyValues.js";

const questions = ["**1번.** 어떤 수에 3을 더해 2배 하면 14이다. 어떤 수는?", "", "① 2 ② 3 ③ 4 ④ 5 ⑤ 6", "", "**2번.** 전류의 세기는?", "① 0.2 A ② 0.5 A ③ 2 A ④ 5 A"].join("\n");

describe("정답 번호와 정답 값", () => {
  test("번호 옆에 적은 값이 다른 보기이면 알린다", () => {
    const [first, ...rest] = wrongKeys(`${questions}\n\n| 문항 | 정답 | 해설 |\n|---|---|---|\n| 1번 | ④ (4) | 2(x+3)=14, x=4 |\n| 2번 | ② | I = 5 ÷ 10 = 0.5 A |`);
    expect(first).toContain("1번 정답 번호 ④");
    expect(first).toContain("보기 번호: ③");
    expect(rest).toEqual([]);
  });
  test("값을 옆에 적지 않아도 풀이 끝의 값으로 본다", () => {
    expect(wrongKeys(`${questions}\n| 2 | ③ | 5점 | I = 5 V ÷ 10 옴 = 0.5 A |`)).toHaveLength(1);
  });
  test("맞는 정답표와 값이 없는 정답표는 두고, 보기를 줄마다 적어도 읽는다", () => {
    expect(wrongKeys(`${questions}\n| 1 | ③ 4 | x=4 |\n| 2 | ④ | 전류는 전압에 비례한다 |`)).toEqual([]);
    expect(wrongKeys("1. 텃밭의 위치는?\n① gym\n② library\n③ science building\n\n**1. ② science building**")).toHaveLength(1);
  });
  test("보기와 정답을 (1)로 적은 시험지도 본다", () => {
    const quiz = "**1. (25점) Who writes the notes?**\n\n(1) Minho  (2) Seoyeon  (3) the teacher\n\n**1. 정답: ";
    expect(wrongKeys(`${quiz}(3) Seoyeon**`)).toHaveLength(1);
    expect(wrongKeys(`${quiz}(2) Seoyeon**`)).toEqual([]);
  });
  test("A형과 B형처럼 같은 번호의 보기가 둘이면 짐작하지 않는다", () => {
    expect(wrongKeys(`1. A\n① 1 ② 2 ③ 3\n1. B\n① 3 ② 1 ③ 2\n| 1 | ① 3 |`)).toEqual([]);
  });
});
