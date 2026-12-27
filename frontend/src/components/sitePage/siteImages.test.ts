import { foldImages, imageData } from "./siteImages";

test("코드로 볼 때 긴 그림은 접고, 고친 코드에 다시 넣는다", () => {
  const data = `data:image/jpeg;base64,${"A".repeat(500)}`;
  const { code, unfold } = foldImages(`<img src="${data}" alt="하나"><img src="data:image/png;base64,AAAA">`);
  expect(code).toBe('<img src="photo:1" alt="하나"><img src="data:image/png;base64,AAAA">');
  expect(unfold(code.replace("하나", "둘"))).toContain(`<img src="${data}" alt="둘">`);
  expect(unfold("photo:9")).toBe("photo:9");
});

test("브라우저가 그리는 작은 그림은 그대로 담고, 다른 형식은 작아도 바꿔 담는다. 읽지 못하면 던진다", async () => {
  const read = jest.fn().mockRejectedValue(new Error("unreadable"));
  Object.assign(window, { createImageBitmap: read });
  expect(await imageData(new File(["a"], "a.png", { type: "image/png" }))).toMatch(/^data:image\/png;base64,/);
  expect(read).not.toHaveBeenCalled();
  await expect(imageData(new File(["a"], "a.heic", { type: "image/heic" }))).rejects.toThrow("unreadable");
  delete (window as { createImageBitmap?: unknown }).createImageBitmap;
});
