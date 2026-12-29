import {
  findInlineImages,
  hasInlineImage,
  decodeInlineImage,
  inlineImageKey,
  inlineImageViewUrl,
  replaceInlineImages,
} from "../../src/utils/inlineImages.js";

const PNG_1PX =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const PNG_URL = `data:image/png;base64,${PNG_1PX}`;

describe("inlineImages", () => {
  test("finds base64 images in HTML img tags and markdown images", () => {
    const text = `<p>a</p><img src="${PNG_URL}" width="300">\n\n![](${PNG_URL})`;
    const found = findInlineImages(text);
    expect(found).toHaveLength(2);
    expect(found[0]).toEqual({ dataUrl: PNG_URL, mime: "image/png", base64: PNG_1PX });
    expect(hasInlineImage(text)).toBe(true);
  });

  test("ignores plain URLs and non-strings", () => {
    expect(findInlineImages('<img src="https://x/api/posts/file/view?key=a">')).toEqual([]);
    expect(findInlineImages(null)).toEqual([]);
    expect(findInlineImages({})).toEqual([]);
    expect(hasInlineImage("data:text/plain;base64,aGk=")).toBe(false);
  });

  test("decodes supported types and rejects svg", () => {
    const decoded = decodeInlineImage({ mime: "image/png", base64: PNG_1PX });
    expect(decoded.ext).toBe("png");
    expect(decoded.buffer.subarray(1, 4).toString()).toBe("PNG");
    expect(decoded.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(decodeInlineImage({ mime: "image/jpg", base64: PNG_1PX }).mime).toBe("image/jpeg");
    expect(decodeInlineImage({ mime: "image/svg+xml", base64: "PHN2Zz4=" })).toBeNull();
  });

  test("content-addressed key is stable and viewable", () => {
    const decoded = decodeInlineImage({ mime: "image/png", base64: PNG_1PX });
    const key = inlineImageKey("bmr", decoded);
    expect(key).toBe(inlineImageKey("bmr", decodeInlineImage({ mime: "image/png", base64: PNG_1PX })));
    expect(key.split("/")[1]).toBe("posts");
    expect(inlineImageViewUrl("https://next.altsis.org/", key)).toBe(
      `https://next.altsis.org/api/posts/file/view?key=${encodeURIComponent(key)}`
    );
  });

  test("replaces only mapped images and reports shrink; idempotent", () => {
    const other = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
    const text = `<img src="${PNG_URL}"><img src="${other}"><img src="${PNG_URL}">`;
    const map = new Map([[PNG_URL, "https://h/v?key=k"]]);
    const r = replaceInlineImages(text, map);
    expect(r.replaced).toBe(2);
    expect(r.text).toBe(`<img src="https://h/v?key=k"><img src="${other}"><img src="https://h/v?key=k">`);
    expect(r.removedBytes).toBe(2 * (PNG_URL.length - "https://h/v?key=k".length));
    expect(replaceInlineImages(r.text, map).replaced).toBe(0);
  });
});
