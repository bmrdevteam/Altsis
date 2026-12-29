import fs from "fs";
import path from "path";
import { validateHtml, validateManifest } from "../../src/services/altAppPackage.js";

const examples = [
  ["booking.html", "bookings", "shared"],
  ["request.html", "requests", "submission"],
  ["chat.html", "messages", "shared"],
];

describe("alt app examples", () => {
  test.each(examples)("%s 화면과 기록 정의가 패키지 규칙을 통과한다", (file, collection, policy) => {
    const html = fs.readFileSync(
      path.resolve(__dirname, "../../../docs/alt-app/examples", file),
      "utf8"
    );
    expect(validateHtml(html)).toContain("altsis.from");
    const manifest = validateManifest({
      sdkVersion: "1",
      title: collection,
      policyTemplate: policy,
      collections: [{ name: collection, fields: [{ key: "title", type: "string" }] }],
    });
    expect(manifest.collections[0].name).toBe(collection);
  });
});
