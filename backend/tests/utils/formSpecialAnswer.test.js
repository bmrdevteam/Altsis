jest.mock("../../src/_s3/fileBucket.js", () => ({
  fileS3: {},
  fileBucket: "test-bucket",
  signUrl: jest.fn(),
  signUrlForView: jest.fn(),
}));

import {
  normalizeSpecialAnswer,
  sanitizeSpecialAnswers,
} from "../../src/utils/formSpecialAnswer.js";

const ACADEMY = "academy-a";
const formKey = `${ACADEMY}/forms/1700000000000_abc.png`;

describe("normalizeSpecialAnswer", () => {
  test("empty values become null", () => {
    expect(normalizeSpecialAnswer("signature", null, ACADEMY)).toEqual({
      ok: true,
      value: null,
    });
    expect(normalizeSpecialAnswer("location", "", ACADEMY)).toEqual({
      ok: true,
      value: null,
    });
  });

  test("signature keeps only stored props and stamps signedAt", () => {
    const result = normalizeSpecialAnswer(
      "signature",
      {
        originalName: "서명.png",
        key: formKey,
        mimeType: "image/png",
        size: 1234,
        evil: "<script>",
      },
      ACADEMY
    );
    expect(result.ok).toBe(true);
    expect(result.value).toMatchObject({
      originalName: "서명.png",
      key: formKey,
      mimeType: "image/png",
      size: 1234,
    });
    expect(result.value.evil).toBeUndefined();
    expect(Number.isNaN(Date.parse(result.value.signedAt))).toBe(false);
  });

  test("drawing has no signedAt", () => {
    const result = normalizeSpecialAnswer(
      "drawing",
      { originalName: "그림.png", key: formKey, signedAt: "2026-01-01" },
      ACADEMY
    );
    expect(result.ok).toBe(true);
    expect(result.value.signedAt).toBeUndefined();
  });

  test("rejects keys outside this academy's form uploads", () => {
    for (const key of [
      `academy-b/forms/x.png`,
      `${ACADEMY}/archive/x.png`,
      `${ACADEMY}/forms/../backup/x`,
      "",
    ]) {
      expect(
        normalizeSpecialAnswer("signature", { originalName: "a", key }, ACADEMY)
          .ok
      ).toBe(false);
    }
  });

  test("rejects non-image mime types", () => {
    expect(
      normalizeSpecialAnswer(
        "drawing",
        { originalName: "a.html", key: formKey, mimeType: "text/html" },
        ACADEMY
      ).ok
    ).toBe(false);
  });

  test("location validates range and trims label", () => {
    expect(
      normalizeSpecialAnswer(
        "location",
        { lat: 37.5, lng: 127.1, label: "  운동장  ", extra: 1 },
        ACADEMY
      )
    ).toEqual({ ok: true, value: { lat: 37.5, lng: 127.1, label: "운동장" } });
    expect(
      normalizeSpecialAnswer("location", { lat: 37.5, lng: 127.1, label: " " }, ACADEMY)
        .value
    ).toEqual({ lat: 37.5, lng: 127.1 });
    expect(
      normalizeSpecialAnswer("location", { lat: 100, lng: 0 }, ACADEMY).ok
    ).toBe(false);
    expect(
      normalizeSpecialAnswer("location", { lat: "37", lng: 127 }, ACADEMY).ok
    ).toBe(false);
    expect(normalizeSpecialAnswer("location", [1, 2], ACADEMY).ok).toBe(false);
  });
});

describe("sanitizeSpecialAnswers", () => {
  const fields = [
    { _id: "f1", type: "location", label: "장소" },
    { _id: "f2", type: "text", label: "이름" },
    { _id: "f3", type: "signature", label: "서명" },
  ];

  test("rewrites matching fields in place and leaves others", () => {
    const data = {
      f1: { lat: 1, lng: 2, junk: true },
      f2: { anything: 1 },
    };
    expect(sanitizeSpecialAnswers(fields, data, ACADEMY)).toBeNull();
    expect(data.f1).toEqual({ lat: 1, lng: 2 });
    expect(data.f2).toEqual({ anything: 1 });
    expect("f3" in data).toBe(false);
  });

  test("returns a labelled error for bad values", () => {
    const data = { f3: { originalName: "a", key: "other/forms/x" } };
    expect(sanitizeSpecialAnswers(fields, data, ACADEMY)).toEqual({
      message: "서명: 이미지 파일이 올바르지 않습니다.",
      code: "FIELD_ANSWER_IMAGE_INVALID",
      params: { label: "서명" },
    });
  });

  test("ignores missing data", () => {
    expect(sanitizeSpecialAnswers(fields, undefined, ACADEMY)).toBeNull();
  });
});
