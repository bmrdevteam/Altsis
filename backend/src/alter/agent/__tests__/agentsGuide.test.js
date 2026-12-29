import { existsSync, readFileSync } from "fs";
import { dirname, join } from "path";

// 계획 6단계: AGENTS.md는 원칙과 계약만 둔다. 도구·스킬별 세부 규칙은 documentation/alter/tool-scopes.md로 옮겼다
// (30.7KB → 18KB). 다시 커지지 않게 크기를 묶는다. 늘려야 하면 세부를 그 문서로 옮기거나 이 상한을 고쳐 리뷰를 받는다.
const GUIDE_BYTES_LIMIT = 18500;
const guidePath = join(process.cwd(), "src/alter/AGENTS.md");

describe("Alter 코딩 안내(AGENTS.md)", () => {
  const text = readFileSync(guidePath, "utf8");

  it("크기가 묶여 있다", () => {
    expect(Buffer.byteLength(text, "utf8")).toBeLessThanOrEqual(GUIDE_BYTES_LIMIT);
  });

  it("상대 링크가 모두 있는 파일을 가리킨다", () => {
    const links = [...text.matchAll(/\]\((\.[^)#]+)\)/g)].map((match) => match[1]);
    expect(links.length).toBeGreaterThan(0);
    const missing = links.filter((link) => !existsSync(join(dirname(guidePath), link)));
    expect(missing).toEqual([]);
  });
});
