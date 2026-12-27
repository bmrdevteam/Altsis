/** 붙인 링크의 미리 보기(services/linkPreview.js). 남의 서버는 이 파일 안의 작은 HTTP 서버로 대신한다. */
import http from "http";
import zlib from "zlib";
import { loadLinkPreview, parseLinkPreview } from "../../src/services/linkPreview.js";

const PAGE = '<html><head><meta property="og:title" content="숲 &amp; 생태"><meta property="og:image" content="/a.png"></head></html>';
const EMPTY = { ogTitle: "", ogDescription: "", ogImage: "" };

const ANSWERS = {
  "/page": (res) => res.writeHead(200).end(PAGE),
  "/zipped": (res) => res.writeHead(200, { "Content-Encoding": "gzip" }).end(zlib.gzipSync(PAGE)),
  "/cut": (res) => res.writeHead(200, { "Content-Encoding": "gzip" }).end(zlib.gzipSync(PAGE).subarray(0, 40)),
  "/long": (res) => res.writeHead(200).end(PAGE + "글".repeat(1024 * 1024)),
  "/moved": (res) => res.writeHead(302, { Location: "/page" }).end(),
  "/round": (res) => res.writeHead(302, { Location: "/round" }).end(),
  "/unreadable": (res) => res.writeHead(302, { Location: "http://[" }).end(),
  "/missing": (res) => res.writeHead(404).end(),
};

let server;
let base;
beforeAll(async () => {
  server = http.createServer((req, res) => ANSWERS[req.url](res));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
afterAll(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

/** 시험 서버는 내부 주소라, 주소 검사를 따로 볼 때 말고는 열어 준다. */
const load = (path) => loadLinkPreview(base + path, { canOpen: () => true });

describe("페이지 읽기", () => {
  test.each(["/page", "/zipped", "/moved", "/long"])("%s의 제목과 그림을 읽는다", async (path) => {
    expect(await load(path)).toEqual({ ogTitle: "숲 & 생태", ogDescription: "", ogImage: `${base}/a.png` });
  });

  test.each(["/unreadable", "/round", "/missing", "/cut"])("%s처럼 읽지 못하면 부른 쪽에 오류로 알린다", async (path) => {
    await expect(load(path)).rejects.toThrow();
    expect((await load("/page")).ogTitle).toBe("숲 & 생태");
  });

  test("공개 주소만 열고, 옮겨 간 주소도 다시 본다", async () => {
    await expect(loadLinkPreview(`${base}/page`)).rejects.toThrow("열 수 없는 주소입니다.");
    const seen = [];
    const canOpen = (url) => seen.push(url.pathname) === 1;
    await expect(loadLinkPreview(`${base}/moved`, { canOpen })).rejects.toThrow("열 수 없는 주소입니다.");
    expect(seen).toEqual(["/moved", "/page"]);
  });
});

describe("제목·설명·그림 뽑기", () => {
  const parse = (html) => parseLinkPreview(html, "https://example.com/a/b");

  test("속성의 순서와 따옴표가 달라도 읽는다", () => {
    expect(parse(`<META content='가 > "나"' property='og:title'/><meta name="description" content="It's">`)).toEqual({
      ...EMPTY,
      ogTitle: '가 > "나"',
      ogDescription: "It's",
    });
  });

  test("og 제목이 없거나 비었으면 페이지 제목을 쓴다", () => {
    expect(parse('<meta property="og:title" content=""><title lang="ko">학교 &#39;소식&#39;</title>').ogTitle).toBe("학교 '소식'");
  });

  test("상대 그림 주소를 온전한 주소로 만들고, 만들 수 없으면 그대로 둔다", () => {
    expect(parse('<meta property="og:image" content="c.png">').ogImage).toBe("https://example.com/a/c.png");
    expect(parse('<meta property="og:image" content="http://[">').ogImage).toBe("http://[");
  });

  test("태그 밖의 글과 다른 이름의 속성은 읽지 않는다", () => {
    expect(parse('<meta charset="utf-8"> property="og:title" content="밖"')).toEqual(EMPTY);
    expect(parse('<meta property="og:title" data-content="다른 값">')).toEqual(EMPTY);
  });

  test.each(["<meta ", '<meta property="og:title" ', '<meta content="', "<title", "<title>", "&#x1"])("%s가 이어진 긴 페이지도 길이만큼만 걸린다", (piece) => {
    const html = piece.repeat(Math.ceil((512 * 1024) / piece.length));
    const started = Date.now();
    parse(html);
    expect(Date.now() - started).toBeLessThan(3000);
  });
});
