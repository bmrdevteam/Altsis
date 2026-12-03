import { cannedDraft } from "../../src/services/altAppCanned.js";
import {
  assertAppDeclared,
  declarationGaps,
  parseAppPolicy,
  stampPolicyAttributes,
  usedCapabilities,
} from "../../src/services/altAppCapabilities.js";

describe("alt app capabilities", () => {
  test("독서 기록장은 차트와 아이콘을 적어 둔다", () => {
    const html = cannedDraft("reading").html;
    expect(parseAppPolicy(html).libs).toEqual(expect.arrayContaining(["chart", "icons"]));
    expect(usedCapabilities(html).libs).toEqual(expect.arrayContaining(["chart", "icons"]));
    expect(() => assertAppDeclared(html)).not.toThrow();
  });

  test("실험 기록은 카메라와 위치를 적어 둔다", () => {
    const html = cannedDraft("experiment").html;
    expect(parseAppPolicy(html).permissions).toEqual(expect.arrayContaining(["camera", "geolocation"]));
    expect(declarationGaps(html)).toEqual([]);
  });

  test("적지 않고 차트를 쓰면 게시할 수 없다", () => {
    const html = "<html><body><script>new Chart(canvas, {})</script></body></html>";
    expect(declarationGaps(html).join(" ")).toContain("차트");
    expect(() => assertAppDeclared(html)).toThrow(/차트/);
  });

  test("META에 적은 기능만 화면 태그에 붙인다", () => {
    const html = stampPolicyAttributes("<html lang=\"ko\"></html>", {
      libs: ["chart", "https://cdn.example"],
      permissions: ["camera", "microphone"],
      providers: ["weather", "not a provider"],
    });
    expect(parseAppPolicy(html)).toEqual({
      libs: ["chart"],
      permissions: ["camera"],
      providers: ["weather"],
    });
  });
});
