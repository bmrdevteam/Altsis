/** HTML에서 글자만 남기기(utils/htmlText.js) */
import { htmlText } from "../../src/utils/htmlText.js";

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
