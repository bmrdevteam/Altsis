import { matchDispatchIntent } from "../rules/intent.js";

test("그림에 무엇이 그려져 있는지 묻는 말은 그림 만들기가 아니다(#3223 88묶음)", () => {
  for (const said of ["이 그림에 무엇이 그려져 있는지 한 줄로 설명해 줘.", "이미지에 그려진 것을 알려 줘"]) expect(matchDispatchIntent(said)).not.toBe("generate_image");
  for (const said of ["봄 소풍 그림 그려 줘", "교실 이미지 만들어 줘"]) expect(matchDispatchIntent(said)).toBe("generate_image");
});
