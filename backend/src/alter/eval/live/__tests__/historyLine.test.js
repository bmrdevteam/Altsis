import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { NOT_TO_COPY, WEB_ACTIONS, assistantHistory, draftHistoryLine } from "../historyLine.js";
import { priorDocFromHistory } from "../../../core/draftEdit.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const PAGE = "<!DOCTYPE html><html><body><script>1</script></body></html>";

describe("historyLine", () => {
  test("화면의 기록 줄 문구와 같다(frontend alterUi/draftHistory.ts)", () => {
    const front = fs.readFileSync(path.join(here, "../../../../../../frontend/src/layout/navbar/alterUi/draftHistory.ts"), "utf8");
    expect(front).toContain(`"${WEB_ACTIONS}"`);
    expect(front).toContain(`"${NOT_TO_COPY}"`);
  });

  test("웹 문서 초안은 서버가 앞 웹 문서로 읽는 꼴로 넘어간다", () => {
    const done = { message: "만들었습니다.", draft: { kind: "document", docType: "web", version: 2, title: "성경 읽기 앱", content: PAGE } };
    const row = { role: "assistant", content: assistantHistory(done) };
    expect(row.content.startsWith("만들었습니다.\n\n[작성한 웹 문서「성경 읽기 앱」 2판.")).toBe(true);
    expect(priorDocFromHistory([row])).toMatchObject({ title: "성경 읽기 앱", web: true, version: 2, content: PAGE });
  });

  test("일반 문서와 초안 없는 답", () => {
    expect(draftHistoryLine({ kind: "document", title: "안내문", content: "# 안내" })).toMatch(/^\[작성한 문서「안내문」\. /);
    expect(assistantHistory({ message: "네" })).toBe("네");
    expect(assistantHistory({ confirmation: { summary: "카드" } })).toBe("카드");
  });
});
