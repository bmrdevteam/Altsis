import { matchDispatchIntent } from "../rules/intent.js";

test("그림에 무엇이 그려져 있는지 묻는 말은 그림 만들기가 아니다(#3223 88묶음)", () => {
  for (const said of ["이 그림에 무엇이 그려져 있는지 한 줄로 설명해 줘.", "이미지에 그려진 것을 알려 줘"]) expect(matchDispatchIntent(said)).not.toBe("generate_image");
  for (const said of ["봄 소풍 그림 그려 줘", "교실 이미지 만들어 줘"]) expect(matchDispatchIntent(said)).toBe("generate_image");
});

test("그림이 들어간 문서·발표·활동을 만들라는 말은 그림 한 장이 아니다", () => {
  for (const said of ["그림을 넣은 발표 만들어 줘", "그림 있는 안내문 만들어 줘", "그림일기 활동 만들어 줘", "그림이 들어간 홈페이지 만들어 줘"]) expect(matchDispatchIntent(said)).not.toBe("generate_image");
  for (const said of ["까마귀 그림을 그려보세요.", "산 그림 하나 만들어 줘", "표지에 넣을 산 그림 그려 줘"]) expect(matchDispatchIntent(said)).toBe("generate_image");
});
