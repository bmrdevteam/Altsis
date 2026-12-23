/** 새 웹앱의 첫 화면(services/altApps.js). 한국어는 전과 같은 글자여야 한다(#2687). */
import { STARTER_HTML, starterHtmlFor } from "../../src/services/altApps.js";

const KO = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>웹앱</title>
<style>
  body { font-family: sans-serif; margin: 24px; color: #1f2933; }
  button { padding: 8px 12px; }
</style>
</head>
<body>
  <p>이 화면에 웹앱을 만들 수 있습니다.</p>
</body>
</html>`;

describe("웹앱 첫 화면", () => {
  test("한국어 글자가 그대로다", () => {
    expect(STARTER_HTML).toBe(KO);
  });

  test("학원을 모르는 사람(언어를 정할 수 없음)은 한국어", async () => {
    expect(await starterHtmlFor(null)).toBe(KO);
    expect(await starterHtmlFor({})).toBe(KO);
  });
});
