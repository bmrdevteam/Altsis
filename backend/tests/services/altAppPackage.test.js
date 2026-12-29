import { safeZipPath, validateHtml, validateManifest } from "../../src/services/altAppPackage.js";

describe("alt app package", () => {
  const manifest = {
    sdkVersion: "1",
    title: "예약",
    policyTemplate: "shared",
    collections: [
      {
        name: "bookings",
        fields: [
          { key: "seat", type: "string", required: true },
          { key: "photo", type: "file" },
        ],
      },
    ],
    assets: [{ path: "assets/logo.png" }],
  };

  test("매니페스트는 컬렉션과 파일 참조만 남긴다", () => {
    const normalized = validateManifest(manifest);
    expect(normalized.collections[0].name).toBe("bookings");
    expect(normalized.assets[0].path).toBe("assets/logo.png");
  });

  test("비밀 값과 경로 이탈은 거절한다", () => {
    expect(() => validateManifest({ ...manifest, apiKey: "secret" })).toThrow("비밀");
    expect(() => safeZipPath("../index.html")).toThrow("경로");
    expect(() => safeZipPath("/etc/passwd")).toThrow("경로");
    expect(() => validateHtml('<script src="https://cdn.example/app.js"></script>')).toThrow("외부 스크립트");
    expect(() =>
      validateHtml(
        "<script>var ok=1</script><script>fetch('https://evil.example')</script>"
      )
    ).toThrow("외부 스크립트");
  });

  test("인라인 화면은 허용한다", () => {
    const html = "<!DOCTYPE html><html><body><script>altsis.from('bookings').select()</script></body></html>";
    expect(validateHtml(html)).toContain("bookings");
  });
});
