import {
  formatImageAnswer,
  formatLocationAnswer,
  formatSpecialAnswer,
  isFormImageAnswer,
  isFormLocationAnswer,
  isSpecialAnswerFilled,
  osmViewUrl,
} from "./formSpecialAnswer";

const png = { originalName: "서명.png", key: "a1/form/x.png", mimeType: "image/png" };

describe("formSpecialAnswer", () => {
  test("isFormImageAnswer needs key and name", () => {
    expect(isFormImageAnswer(png)).toBe(true);
    expect(isFormImageAnswer({ ...png, key: "  " })).toBe(false);
    expect(isFormImageAnswer({ key: "k" })).toBe(false);
    expect(isFormImageAnswer([png])).toBe(false);
    expect(isFormImageAnswer(null)).toBe(false);
    expect(isFormImageAnswer("k")).toBe(false);
  });

  test("isFormLocationAnswer checks finite, in-range coords", () => {
    expect(isFormLocationAnswer({ lat: 37.5, lng: 127 })).toBe(true);
    expect(isFormLocationAnswer({ lat: 91, lng: 0 })).toBe(false);
    expect(isFormLocationAnswer({ lat: 0, lng: -181 })).toBe(false);
    expect(isFormLocationAnswer({ lat: "37", lng: 127 })).toBe(false);
    expect(isFormLocationAnswer({ lat: NaN, lng: 127 })).toBe(false);
    expect(isFormLocationAnswer(undefined)).toBe(false);
  });

  test("formatLocationAnswer shows label with coords", () => {
    expect(formatLocationAnswer({ lat: 37.123456, lng: 127.000001 })).toBe(
      "37.12346, 127.00000"
    );
    expect(
      formatLocationAnswer({ lat: 37.5, lng: 127, label: " 학교 운동장 " })
    ).toBe("학교 운동장 (37.50000, 127.00000)");
    expect(formatLocationAnswer({})).toBe("");
  });

  test("osmViewUrl points at the marker", () => {
    expect(osmViewUrl({ lat: 37.5, lng: 127.1 })).toBe(
      "https://www.openstreetmap.org/?mlat=37.5&mlon=127.1#map=17/37.5/127.1"
    );
  });

  test("formatImageAnswer distinguishes signature and drawing", () => {
    expect(formatImageAnswer("drawing", png)).toBe("그림 제출");
    expect(formatImageAnswer("signature", png)).toBe("서명함");
    expect(
      formatImageAnswer("signature", { ...png, signedAt: "bad" })
    ).toBe("서명함");
    expect(
      formatImageAnswer("signature", {
        ...png,
        signedAt: "2026-12-10T03:00:00.000Z",
      })
    ).toMatch(/^서명함 · /);
    expect(formatImageAnswer("signature", null)).toBe("");
  });

  test("formatSpecialAnswer / isSpecialAnswerFilled ignore other types", () => {
    expect(formatSpecialAnswer("text", "x")).toBeNull();
    expect(isSpecialAnswerFilled("rating", 3)).toBeNull();
    expect(isSpecialAnswerFilled("signature", png)).toBe(true);
    expect(isSpecialAnswerFilled("location", null)).toBe(false);
    expect(formatSpecialAnswer("location", { lat: 1, lng: 2 })).toBe(
      "1.00000, 2.00000"
    );
  });
});
