/** AWS 접근 기록 한 줄을 읽는 규칙. 데이터베이스와 S3 없이 본다. */
import { visitorKey } from "../../src/constants/bots.js";
import { academyInPath, readFileLine, visitReader } from "../../src/services/usage/accessLogs.js";

const SECRET = "a".repeat(64);
const CHROME = "Mozilla/5.0%20(Windows%20NT%2010.0;%20Win64;%20x64)%20AppleWebKit/537.36%20Chrome/143.0.0.0%20Safari/537.36";
const HEAD = "#Fields: date time sc-bytes cs-method cs-uri-stem cs(Referer) cs(User-Agent)";
const visit = (path, { method = "GET", referer = "-", agent = CHROME } = {}) => {
  const read = visitReader();
  expect(read("#Version: 1.0")).toBeNull();
  expect(read(HEAD)).toBeNull();
  return read(["2026-12-29", "01:02:03", "2214", method, path, referer, agent].join("\t"));
};

describe("주소에서 학원 찾기", () => {
  test.each([
    ["/haetsal", "haetsal"],
    ["/haetsal/login", "haetsal"],
    ["/haetsal/s1/boards", "haetsal"],
    ["/sites/haetsal/home", "haetsal"],
    [`/share/haetsal/${SECRET}`, "haetsal"],
    [`/share/haetsal.${SECRET}`, "haetsal"],
    [`/apps/p/haetsal.${SECRET}`, "haetsal"],
    ["/api/sites/haetsal/page/home", "haetsal"],
    [`/api/shares/open/haetsal/${SECRET}/body`, "haetsal"],
    ["/share/broken", ""],
    ["/", ""],
  ])("%s", (path, academyId) => expect(academyInPath(path)).toBe(academyId));
});

describe("접속 한 줄", () => {
  test("화면을 연 것은 사람 한 번이다", () => {
    expect(visit("/haetsal/login")).toEqual({ date: "2026-12-29", academyId: "haetsal", key: "person", bytes: 2214 });
  });

  test("비밀 글자가 있는 공유 링크도 화면으로 센다", () => {
    expect(visit(`/share/haetsal.${SECRET}`)).toMatchObject({ academyId: "haetsal" });
  });

  test("딸린 파일, 화면이 부른 자료, 보내기는 세지 않는다", () => {
    expect(visit("/static/js/main.1a2b.js")).toBeNull();
    expect(visit("/api/boards")).toBeNull();
    expect(visit("/haetsal/login", { method: "POST" })).toBeNull();
    expect(visit("/api/sites/haetsal/page/home", { referer: "https://school.example/sites/haetsal/home" })).toBeNull();
  });

  test("검색 봇이 홈페이지 문서를 바로 읽은 것은 센다", () => {
    const agent = "Mozilla/5.0%20(compatible;%20Googlebot/2.1;%20+http://www.google.com/bot.html)";
    expect(visit("/api/sites/haetsal/page/home", { agent })).toMatchObject({ academyId: "haetsal", key: "bot:Googlebot" });
  });

  test("칸의 순서는 파일의 머리 줄을 따른다", () => {
    const read = visitReader();
    read("#Fields: cs-uri-stem cs-method date");
    expect(read("/haetsal\tGET\t2026-12-28")).toEqual({ date: "2026-12-28", academyId: "haetsal", key: "other", bytes: 0 });
  });
});

describe("봇 가르기", () => {
  test.each([
    ["Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.3; +https://openai.com/gptbot)", "bot:GPTBot"],
    ["Mozilla/5.0 (compatible; Claude-User/1.0; +Claude-User@anthropic.com)", "bot:Claude-User"],
    ["Cursor-GrokBot-HTTP/1.0", "bot:GrokBot"],
    ["Mozilla/5.0 (compatible; SomeNewBot/1.0)", "other"],
    ["curl/8.5.0", "other"],
    ["", "other"],
    ["Mozilla/5.0 (Linux; Android 12; CUBOT KINGKONG 9) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36", "person"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 KAKAOTALK/25.1.0", "person"],
  ])("%s", (agent, key) => expect(visitorKey(agent)).toBe(key));
});

describe("파일 한 줄", () => {
  const line = ({ operation = "REST.GET.OBJECT", key = "haetsal/chat/a.png", bytes = "5120", auth = "QueryString", agent = "Mozilla/5.0" } = {}) =>
    `owner bucket [29/Dec/2026:00:00:38 +0000] 192.0.2.3 arn:aws:iam::1:user/x 3E57 ${operation} ${key} "GET /${key}?X-Amz-Date=1 HTTP/1.1" 200 - ${bytes} 5120 7 6 "https://school.example/" "${agent}" - hostid= SigV4 ECDHE-RSA-AES128-GCM-SHA256 ${auth} bucket.s3.amazonaws.com TLSv1.2 - -`;

  test("사람이 받은 것은 날짜와 키, 보낸 크기로 읽는다", () => {
    expect(readFileLine(line())).toEqual({ date: "2026-12-29", path: "haetsal/chat/a.png", bytes: 5120 });
    expect(readFileLine(line({ auth: "-" }))).toMatchObject({ bytes: 5120 });
  });

  test("프로그램 이름에 따옴표가 있어도 읽는다", () => {
    expect(readFileLine(line({ agent: 'odd "agent" 1' }))).toMatchObject({ bytes: 5120 });
    expect(readFileLine(line({ agent: 'odd "agent" 1', auth: "AuthHeader" }))).toBeNull();
  });

  test("서버가 읽은 것, 올린 것, 보낸 것이 없는 줄은 세지 않는다", () => {
    expect(readFileLine(line({ auth: "AuthHeader" }))).toBeNull();
    expect(readFileLine(line({ operation: "REST.PUT.OBJECT" }))).toBeNull();
    expect(readFileLine(line({ bytes: "-" }))).toBeNull();
    expect(readFileLine("")).toBeNull();
  });
});
