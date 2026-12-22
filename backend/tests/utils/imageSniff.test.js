/**
 * 글 파일 보기가 이미지만 내보내도록, 파일 앞부분 바이트로 이미지인지 판정한다.
 */
import { sniffImageMime } from "../../src/utils/imageSniff.js";

const bytes = (...values) => Buffer.from(values);
const text = (value) => Buffer.from(value, "latin1");

describe("sniffImageMime", () => {
  test("recognizes the image formats that can be uploaded", () => {
    expect(sniffImageMime(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0))).toBe("image/png");
    expect(sniffImageMime(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0))).toBe("image/jpeg");
    expect(sniffImageMime(text("GIF89a...."))).toBe("image/gif");
    expect(sniffImageMime(text("GIF87a...."))).toBe("image/gif");
    expect(sniffImageMime(Buffer.concat([text("RIFF"), bytes(1, 2, 3, 4), text("WEBPVP8 ")]))).toBe("image/webp");
  });

  test("anything else is not an image, whatever it is called", () => {
    expect(sniffImageMime(text("%PDF-1.7"))).toBeNull();
    expect(sniffImageMime(text("PK\u0003\u0004"))).toBeNull();
    expect(sniffImageMime(text("<svg xmlns='http://www.w3.org/2000/svg'>"))).toBeNull();
    expect(sniffImageMime(Buffer.concat([text("RIFF"), bytes(1, 2, 3, 4), text("WAVEfmt ")]))).toBeNull();
    expect(sniffImageMime(text("hello"))).toBeNull();
  });

  test("empty, short or missing input is not an image", () => {
    expect(sniffImageMime(Buffer.alloc(0))).toBeNull();
    expect(sniffImageMime(bytes(0xff, 0xd8))).toBeNull();
    expect(sniffImageMime(null)).toBeNull();
    expect(sniffImageMime(undefined)).toBeNull();
    expect(sniffImageMime("GIF89a")).toBeNull();
  });
});
