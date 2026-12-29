/** HTML과 마크다운에서 글자만 남기기(utils/htmlText.js) */
import { htmlText, replaceImages, replaceTags, trimRowEnd } from "../../src/utils/htmlText.js";

const words = (html) => htmlText(html).replace(/\s+/g, " ").trim();

test("태그와 보이지 않는 덩이를 빼고 기호를 푼다", () => {
  const html = '<HEAD><title>제목</title></head ><style>p{}</style><p class="a">숲&amp;<b>생태</b>&nbsp;1 &lt; 2</p><script>비밀</SCRIPT>끝';
  expect(words(html)).toBe("숲& 생태 1 < 2 끝");
});

test("이름이 비슷한 태그의 글은 남긴다", () => {
  expect(words("<header>머리</header><p>글</p>")).toBe("머리 글");
});

test("닫히지 않은 태그가 있어도 나머지는 그대로 읽는다", () => {
  expect(words("앞<script>가<style>나</style>다<script>라")).toBe("앞 가 다 라");
  expect(words("<p>1 < 2")).toBe("1 < 2");
  expect(htmlText("")).toBe("");
});

test.each([
  ["여는 괄호만", "<"],
  ["닫히지 않은 script", "<script>"],
  ["닫히지 않은 덩이가 섞인 것", "<script><style><head>"],
  ["끝나지 않은 닫는 태그", "<script></script "],
])("짝이 없는 글이 길어도 길이만큼만 걸린다: %s", (_name, piece) => {
  const html = piece.repeat(Math.ceil(2_000_000 / piece.length));
  const started = Date.now();
  htmlText(html);
  expect(Date.now() - started).toBeLessThan(3000);
});

describe("태그·그림·표 줄 끝", () => {
  test("태그를 바꾸고, 짝이 없는 괄호는 둔다", () => {
    expect(replaceTags("<b>가</b> 1 < 2")).toBe(" 가  1 < 2");
    expect(replaceTags('<img src="a">글<br>', "[그림]", /<img\b[^>]*>/gi)).toBe("[그림]글<br>");
  });

  test("마크다운 그림만 바꾼다", () => {
    expect(replaceImages("앞![가](a.png)뒤![](b)", "[그림]")).toBe("앞[그림]뒤[그림]");
    expect(replaceImages("![가] (a) [나](b) ![다", "[그림]")).toBe("![가] (a) [나](b) ![다");
    expect(replaceImages("![가 ![나](b)", "[그림]")).toBe("[그림]");
  });

  test("줄 끝의 빈 칸만 뗀다", () => {
    expect(trimRowEnd("가 | | 나 | | ")).toBe("가 | | 나");
    expect(trimRowEnd(" | | ")).toBe("");
  });

  test.each([
    ["태그", "<", replaceTags],
    ["그림 이름", "![", replaceImages],
    ["그림 주소", "![](", replaceImages],
    ["빈 칸", " |", (text) => trimRowEnd(`${text}글`)],
  ])("짝이 없는 글이 길어도 길이만큼만 걸린다: %s", (_name, piece, run) => {
    const text = piece.repeat(Math.ceil(2_000_000 / piece.length));
    const started = Date.now();
    run(text);
    expect(Date.now() - started).toBeLessThan(3000);
  });
});
