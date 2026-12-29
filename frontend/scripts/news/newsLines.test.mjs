/** 새 소식의 규칙: PR 설명과 제목에서 무엇을 읽고, 무엇을 빼고, 어떻게 모으는가. */
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";

const { collectNews, pullNumbers, readNewsDoc, readPullNews, readSmallNews } = createRequire(import.meta.url)("./newsLines.js");
const pull = (number, title, body = "", merged = "2027-01-05T03:00:00Z") => ({ number, title, body, merged_at: merged });

test("PR 설명의 「새 소식」 줄을 읽는다. 여러 줄이면 여럿이다", () => {
  const body = "## 새 소식\r\n\r\n새 소식: Shift | 입금 계좌 | 비용을 고르고 입금합니다. | learn#apply\r\n- 새 소식: ctrl | 요약 | 긴 글을 줄입니다.\r\n본문";
  assert.deepEqual(readPullNews(body, 7), [
    { pull: 7, key: "shift", title: "입금 계좌", text: "비용을 고르고 입금합니다.", to: "learn#apply" },
    { pull: 7, key: "ctrl", title: "요약", text: "긴 글을 줄입니다.", to: "" },
  ]);
});

test("틀의 보기(주석), 모르는 키, 빠진 칸은 소식이 아니다. 밖으로 나가는 주소는 지운다", () => {
  assert.deepEqual(readPullNews("<!-- 새 소식: Alt | 제목 | 설명 | learn#a -->\n새 소식: Meta | 제목 | 설명\n새 소식: Alt | 제목만", 1), []);
  assert.equal(readPullNews("새 소식: Alt | 제목 | 설명 | https://example.com", 1)[0].to, "");
});

test("영어 줄은 순서로 짝을 지어 붙는다. 없으면 한국어만 남는다", () => {
  const body = "새 소식: Alt | 하나 | 첫째.\nNews: One | The first.\n새 소식: Alt | 둘 | 둘째.\nNews: 빠진 칸\n새 소식: Alt | 셋 | 셋째.";
  assert.deepEqual(readPullNews(body, 1).map(({ en }) => en), [{ title: "One", text: "The first." }, undefined, undefined]);
  const docs = ["## 2026-12-29\n\n- Alt | 가 | 글 (#1)\n- Shift | 나 | 글 (#1)\n- Alt | 다 | 글 (#2)\n"];
  const english = ["## 2026-12-29\n\n- Alt | A | Text (#1)\n- Shift | B | Text (#1)\n"];
  assert.deepEqual(collectNews({ docs, english, pulls: [], shipped: null })[0].big.map(({ en }) => en?.title), ["A", "B", undefined]);
});

test("줄이 없는 기능 추가와 고침은 제목이 작은 고침이 된다", () => {
  assert.deepEqual(readSmallNews("fix(드라이브): 이름을 바꿔도 자리가 그대로 (#12)", 13), { pull: 13, key: "shift", title: "이름을 바꿔도 자리가 그대로" });
  assert.equal(readSmallNews("feat(alter): 다시 묻지 않기", 1).key, "ctrl");
  assert.equal(readSmallNews("fix: 성적표의 빈 줄", 1).key, "alt");
  for (const title of ["docs: 안내", "평가 CSV (#3608 반영)", "fix(owner): 메일", "fix(eval): 채점기", "feat(ci): 배포 모으기"]) assert.equal(readSmallNews(title, 1), null, title);
});

test("이 서버에 올라간 것만, 새 날짜부터, 한 번씩만 모은다", () => {
  const docs = ["# 2026년 12월\n\n## 2026-12-29\n\n- Alt | 메모 벽 | 모아 봅니다. | features#calendar (#10)\n- Alt | 아직 | 안 올라감 (#99)\n\n### 작은 고침\n\n- Shift | 이름 줄 맞춤 (#9)\n"];
  const pulls = [
    pull(11, "feat(board): 새 기능", "새 소식: Shift | 새 기능 | 설명"),
    pull(12, "fix(board): 고침"),
    pull(10, "feat: 메모 벽"),
    pull(98, "feat(board): 아직 안 올라감"),
    // 한국은 이미 다음 날이다
    pull(13, "fix: 늦은 밤", "", "2027-01-05T16:00:00Z"),
  ];
  const news = collectNews({ docs, pulls, shipped: pullNumbers("Merge pull request #10 from a\n시험 서버에 반영 (#11 반영)\n#12 #13 #9") });
  assert.deepEqual(news.map(({ day, big, small }) => [day, big.map((n) => n.pull), small.map((n) => n.pull)]), [
    ["2027-01-06", [], [13]],
    ["2027-01-05", [11], [12]],
    ["2026-12-29", [10], [9]],
  ]);
  assert.equal(collectNews({ docs, pulls: [], shipped: null })[0].big.length, 2);
});

test("적어 둔 소식은 모두 읽힌다", () => {
  const dir = new URL("../../../documentation/news/", import.meta.url);
  for (const name of fs.readdirSync(dir)) {
    const text = fs.readFileSync(new URL(name, dir), "utf8");
    const read = readNewsDoc(text).flatMap(({ big, small }) => [...big, ...small]);
    assert.equal(read.length, text.split("\n").filter((line) => line.startsWith("- ")).length, name);
  }
});
