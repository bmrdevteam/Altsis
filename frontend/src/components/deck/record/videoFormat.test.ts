import { extensionOf, findType, frameOf } from "./videoFormat";

test("영상은 1280×720 안에 들고 두 변이 짝수다", () => {
  expect(frameOf(960, 540)).toEqual({ width: 1280, height: 720 });
  expect(frameOf(960, 720)).toEqual({ width: 960, height: 720 });
  expect(frameOf(540, 960)).toEqual({ width: 720, height: 1280 });
  const { width, height } = frameOf(1123, 794);
  expect([width % 2, height % 2]).toEqual([0, 0]);
});

test("형식에 맞는 확장자를 붙인다", () => {
  expect(extensionOf("video/mp4;codecs=avc1.42E01F,mp4a.40.2")).toBe("mp4");
  expect(extensionOf("video/webm")).toBe("webm");
});

test("녹화할 수 없는 브라우저에서는 형식이 없다", () => {
  expect(findType()).toBeNull();
});
