import { evalDriveFileId, installFakeDrive } from "../fakeDrive.js";

describe("eval fake drive", () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  test("answers only for scenario files with text and restores fetch", async () => {
    const passed = [];
    globalThis.fetch = async (url) => {
      passed.push(String(url));
      return new Response("upstream");
    };
    const restore = installFakeDrive([{ name: "1학기 계획", text: "3월: 시 읽기" }, { name: "목록만" }]);
    const base = `https://www.googleapis.com/drive/v3/files/${evalDriveFileId(0)}`;
    const meta = await (await globalThis.fetch(`${base}?fields=id`)).json();
    expect(meta).toMatchObject({ id: evalDriveFileId(0), name: "1학기 계획" });
    expect(await (await globalThis.fetch(`${base}/export?mimeType=text%2Fplain`)).text()).toBe("3월: 시 읽기");
    await globalThis.fetch("https://api.openai.com/v1/models");
    expect(passed).toEqual(["https://api.openai.com/v1/models"]);
    restore();
    await globalThis.fetch(`${base}?fields=id`);
    expect(passed).toHaveLength(2);
  });

  test("changes nothing when no file has text", () => {
    const before = globalThis.fetch;
    installFakeDrive([{ name: "목록만" }])();
    expect(globalThis.fetch).toBe(before);
  });
});
