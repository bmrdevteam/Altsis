import { asksAnotherOne } from "../rules/anotherOne.js";

test.each(["하나 더 만들어 줘", "10일에도 잡아 줘", "11번 것도 써 줘"])("%s: 하나 더", (said) => expect(asksAnotherOne(said)).toBe(true));
test.each(["11번 것도 한 문장으로 줄여 줘", "12번 것도 태도 문장을 빼 줘", "11번 것만 줄여 줘"])("%s: 앞 카드를 고치는 말(#3223 90묶음)", (said) =>
  expect(asksAnotherOne(said)).toBe(false));
