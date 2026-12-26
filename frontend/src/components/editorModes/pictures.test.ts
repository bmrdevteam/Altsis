import { embedPictures, splitPictures } from "./pictures";

const png = () => new Blob(["그림"], { type: "image/png" });
const answers: Record<string, () => { ok: boolean; status?: number; blob?: () => Promise<Blob> }> = {
  "https://s/a.png?k=1&v=2": () => ({ ok: true, blob: async () => png() }),
  "https://s/none.png": () => ({ ok: false, status: 404 }),
};
const mockFetch = jest.fn();
beforeEach(() => {
  mockFetch.mockImplementation(async (url: string) => {
    if (!answers[url]) throw new Error("blocked");
    return answers[url]();
  });
  (global as any).fetch = mockFetch;
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
});

test("글에서 그림을 떼어 낸다", () => {
  expect(splitPictures('앞 ![설명](https://s/a.png "제목") 뒤 <img alt="" src="b.png" width="10" /> [링크](https://c)')).toEqual({
    text: "앞  뒤  [링크](https://c)",
    pictures: ["https://s/a.png", "b.png"],
  });
});

test("읽은 그림은 글에 담고, 읽지 못한 그림은 주소 그대로 둔다", async () => {
  const done = await embedPictures(
    '![가](https://s/a.png?k=1&v=2)\n<img src="https://s/a.png?k=1&amp;v=2" width="10">\n![](https://s/none.png)\n![](https://x/y.png)\n![](data:image/png;base64,AA)',
  );
  const lines = done.split("\n");
  expect(lines[0]).toMatch(/^!\[가\]\(data:image\/png;base64,[^)]+\)$/);
  expect(lines[1]).toMatch(/^<img src="data:image\/png;base64,[^"]+" width="10">$/);
  expect(lines.slice(2)).toEqual(["![](https://s/none.png)", "![](https://x/y.png)", "![](data:image/png;base64,AA)"]);
  expect(mockFetch).toHaveBeenCalledTimes(3);
});
