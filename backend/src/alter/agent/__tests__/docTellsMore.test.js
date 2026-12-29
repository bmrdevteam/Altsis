import { withTold } from "../docTells.js";

const told = ["대상은 선착순으로 정합니다", "비용은 운영비로 냅니다", "담당은 총무부입니다", "우산을 챙겨 오세요", "점심은 각자 먹습니다"];

describe("정해 넣은 내용을 알리는 줄", () => {
  test("셋까지는 그대로 적는다", () => {
    const out = withTold("만들었습니다.", told.slice(0, 3));
    expect(out).toContain("「담당은 총무부입니다」");
    expect(out).not.toContain("곳 더");
  });
  test("더 있으면 몇 곳인지 밝힌다", () => {
    const out = withTold("만들었습니다.", told);
    expect(out).toContain("문서에 2곳 더 있으니");
    expect(out).not.toContain("우산을");
  });
  test("답이 이미 말한 줄은 세지 않는다", () => {
    expect(withTold("우산을 챙겨 오세요. 점심은 각자 먹습니다.", told)).not.toContain("곳 더");
  });
});
