import { askedBoxes, askedShapes, extraBoxes, wrongShapes } from "../askedShape.js";
import { swappedOwners } from "../perOwner.js";

test("수로 정한 줄·문장·단계와 그 대상을 읽는다. 하나마다 정한 수와 글 전체의 수는 두지 않는다", () => {
  expect(askedShapes("장소 안내는 두 줄로 줄여 줘. 표는 두고")).toEqual([{ target: ["장소", "안내"], unit: "줄", n: 2 }]);
  expect(askedShapes("이름을 바꾸고 까닭을 딱 4문장으로 써 줘")).toEqual([{ target: ["까닭"], unit: "문장", n: 4 }]);
  expect(askedShapes("빌리는 방법만 1, 2, 3, 4 단계로")).toEqual([{ target: ["방법"], unit: "단계", n: 4 }]);
  for (const text of ["풀이는 문항마다 한 줄로 줄여 줘", "세 줄로 요약해 줘", "준비물 줄은 빼 줘", "3단계 평가야"]) expect(askedShapes(text)).toEqual([]);
});

test("가리킨 부분의 수가 다를 때만 알린다", () => {
  const steps = (n) => `- **기간:** 3월\n- **빌리는 방법:**\n${Array.from({ length: n }, (_, i) => `  ${i + 1}. 일을 합니다.`).join("\n")}\n- **문의:** 담임`;
  const request = "빌리는 방법만 1, 2, 3 단계로 바꿔 줘";
  expect(wrongShapes({ request, after: steps(3) })).toEqual([]);
  expect(wrongShapes({ request, after: steps(2) })[0]).toContain("3단계, 쓴 글 2단계");
  expect(wrongShapes({ request, after: "방법은 정하지 않음" })).toEqual([]);
  const memo = "2. 신청 까닭\n  가. 책을 읽히고자 합니다.\n  나. 수업에 쓰겠습니다.\n\n3. 2027. 3. 2.(화)에 시작합니다. 끝.";
  expect(wrongShapes({ request: "까닭을 두 문장으로 줄여 줘", after: memo })).toEqual([]);
  expect(wrongShapes({ request: "까닭을 세 문장으로 줄여 줘", after: memo })).toHaveLength(1);
  const talks = (n) => Array.from({ length: n }, (_, i) => `## 안건 ${i + 1}\n**의견:** 말함.\n**결정:** 정함.`).join("\n");
  expect(wrongShapes({ request: "의견 내용은 두 줄로 줄여 줘", after: talks(3) })).toHaveLength(1);
  expect(wrongShapes({ request: "의견 내용은 두 줄로 줄여 줘", after: talks(2) })).toEqual([]);
});

test("이름을 늘어놓은 칸보다 더 만든 칸을 문항마다 되풀이될 때만 알린다", () => {
  const request = "이걸로 활동지 만들어 줘. 예상하기, 해 보기, 알게 된 점 칸으로 나눠서. 답은 빼고.";
  expect(askedBoxes(request)).toEqual(["예상하기", "해 보기", "알게 된 점"]);
  expect(askedBoxes("모둠을 네 칸으로 나눠 줘")).toEqual([]);
  const sheet = (names) => [1, 2].map((q) => `## 문제 ${q}\n${names.map((name, i) => `**(${i + 1}) ${name}**\n____`).join("\n")}`).join("\n");
  expect(extraBoxes({ request, after: sheet(["예상하기", "해 보기", "알게 된 점"]) })).toEqual([]);
  expect(extraBoxes({ request, after: sheet(["예상하기", "해 보기", "정리", "알게 된 점"]) })[0]).toContain("「정리」");
});

test("앞에서 정한 수의 임자가 바뀐 글만 알린다", () => {
  const before = "| 권수 | 한 집당 4권 |\n장소가 좁아 **한 집당 4권**으로 정함. 1인당 2,000원";
  expect(swappedOwners({ before, after: "한 사람이 책을 4권까지 가져와요." })).toHaveLength(1);
  expect(swappedOwners({ before, after: "한 집에서 책을 4권까지 가져와요. 한 명 2,000원" })).toEqual([]);
  expect(swappedOwners({ before: `${before}\n한 사람에 4권으로 바꾸자`, after: "한 사람이 4권" })).toEqual([]);
  expect(swappedOwners({ before, after: "책은 4권까지예요. 한 사람이 5권" })).toEqual([]);
});
