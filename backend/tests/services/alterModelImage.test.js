/** 모델에 보낼 사진: 큰 사진은 줄이고, 형식은 파일 이름이 아니라 내용으로 정한다. */
import sharp from "sharp";
import { KEEP_BYTES, MAX_SIDE, imageForModel } from "../../src/services/alterModelImage.js";
import { buildMultimodalUserContent, loadAlterImageParts } from "../../src/services/alterAttachments.js";

const plain = (width, height) => sharp({ create: { width, height, channels: 3, background: "#4080c0" } });
/** 줄여지지 않는 무늬라 파일이 큰 사진 */
const noisy = (width, height) => sharp({ create: { width, height, channels: 3, background: "#808080", noise: { type: "gaussian", mean: 128, sigma: 60 } } });
const image = (key, name = "a.jpg") => ({ kind: "image", key, name, mimeType: "image/jpeg" });
const store = (files) => async (key) => ({ Body: files[key] });

describe("모델에 보낼 사진", () => {
  test("AI 회사가 받지 않는 큰 사진을 줄인다", async () => {
    const original = await noisy(4000, 3000).jpeg({ quality: 95 }).toBuffer();
    expect(original.length * 4 / 3).toBeGreaterThan(10 * 1024 * 1024); // Anthropic 한 장 한도(base64 10MB)를 넘는 사진
    const { data, mimeType } = await imageForModel(original);
    expect(mimeType).toBe("image/jpeg");
    expect(await sharp(data).metadata()).toMatchObject({ format: "jpeg", width: MAX_SIDE, height: 1536 });
    expect(data.length).toBeLessThan(5 * 1024 * 1024);
  });

  test("파일은 작아도 한 변이 한도를 넘으면 줄인다", async () => {
    const { data } = await imageForModel(await plain(9000, 300).png().toBuffer());
    expect((await sharp(data).metadata()).width).toBe(MAX_SIDE);
  });

  test("맞는 크기의 사진은 그대로 보낸다", async () => {
    const small = await plain(800, 600).png().toBuffer();
    expect(small.length).toBeLessThan(KEEP_BYTES);
    expect(await imageForModel(small)).toEqual({ data: small, mimeType: "image/png" });
  });

  test("휴대폰이 눕혀 저장한 사진은 바로 세운다", async () => {
    const { data } = await imageForModel(await plain(400, 200).withMetadata({ orientation: 6 }).jpeg().toBuffer());
    expect(await sharp(data).metadata()).toMatchObject({ width: 200, height: 400 });
  });

  test("이름과 속이 다른 사진은 속을 보고 형식을 적는다", async () => {
    const webp = await plain(100, 100).webp().toBuffer();
    const [part] = await loadAlterImageParts([image("k", "사진.jpg")], { getObject: store({ k: webp }) });
    expect(part).toEqual({ type: "image", mimeType: "image/webp", data: webp.toString("base64"), name: "사진.jpg" });
  });

  test("읽지 못하는 사진은 빼고 나머지를 보낸다", async () => {
    const good = await plain(10, 10).png().toBuffer();
    const parts = await loadAlterImageParts([image("bad"), image("good")], { getObject: store({ bad: Buffer.from("사진 아님"), good }) });
    expect(parts).toHaveLength(1);
  });

  test("스킬은 읽지 못한 사진이 있으면 모델을 부르기 전에 알린다", async () => {
    const deps = { getObject: store({ bad: Buffer.from("사진 아님") }) };
    await expect(buildMultimodalUserContent("써 줘", [image("bad")], deps)).rejects.toMatchObject({ code: "AI_NEEDS_INPUT", status: 400 });
    await expect(buildMultimodalUserContent("써 줘", [])).resolves.toBe("써 줘");
  });
});
