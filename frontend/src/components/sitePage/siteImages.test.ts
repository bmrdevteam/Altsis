import { foldImages } from "./siteImages";

test("코드로 볼 때 긴 그림은 접고, 고친 코드에 다시 넣는다", () => {
  const data = `data:image/jpeg;base64,${"A".repeat(500)}`;
  const { code, unfold } = foldImages(`<img src="${data}" alt="하나"><img src="data:image/png;base64,AAAA">`);
  expect(code).toBe('<img src="photo:1" alt="하나"><img src="data:image/png;base64,AAAA">');
  expect(unfold(code.replace("하나", "둘"))).toContain(`<img src="${data}" alt="둘">`);
  expect(unfold("photo:9")).toBe("photo:9");
});
