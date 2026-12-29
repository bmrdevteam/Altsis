/**
 * 확인 카드 표에 누르기 전에 확인할 내용(글 본문, 활동 문항·보기·정답)이 보인다(2026-12-16 기준선).
 */
import { expectCardSaid } from "./helpers/cardSaid.js";
import writePost from "../defs/writePost.tool.js";
import { activityBody, activityCardTable } from "../lib/activitySpec.js";

const DEV = { _id: "6b1dcd3a1d00a5b4e41ed198", name: "Altsis 개발팀" };

test("글쓰기 카드 표에 본문이 보인다", async () => {
  const ctx = {
    user: { _id: "u1", userId: "t1", userName: "김선생" },
    academyId: "acad",
    school: { _id: "s1" },
    pageContext: {},
    userMessage: "Altsis 개발팀 보드에 '[측정] 공지' 글을 비공개로 써 줘. 본문은 '측정용 글입니다.'",
    deps: { loadWritableBoards: async () => [DEV], loadMyPosts: async () => [] },
  };
  const out = await writePost.propose(ctx, { action: "create", board: "Altsis 개발팀", title: "[측정] 공지", content: "# 안내\n측정용 글입니다." });
  expectCardSaid(out, "write_post");
  expect(out.card.fields).toEqual([
    { label: "보드", value: "Altsis 개발팀" },
    { label: "제목", value: "[측정] 공지" },
    { label: "공개", value: "비공개 초안" },
    { label: "본문", value: "안내 / 측정용 글입니다." },
  ]);
});

test("활동 카드 표에 문항마다 유형·보기·정답이 보이고, 넘치면 수만 적는다", () => {
  const spec = {
    kind: "quiz",
    title: "어린 왕자 독서 확인",
    questions: [
      { label: "어린 왕자가 떠나온 별은?", type: "radio", options: ["B612", "지구"], answer: "B612" },
      { label: "가장 기억에 남는 장면은?", type: "textarea" },
    ],
  };
  const table = activityCardTable({ boardName: "Altsis 개발팀", spec, body: activityBody(spec) });
  // 글자(이름표·값)는 그대로다. 시스템 값에는 종류와 값이 옆에 붙는다(다른 언어 화면용, sayings.test.js가 본다).
  expect(table.fields[1]).toMatchObject({ label: "종류", value: "퀴즈" });
  // 공개·마감은 따로 한 줄, 말하지 않은 값은 「지정 안 함」(#1758)
  expect(table.fields[3]).toMatchObject({ label: "공개·기간", value: "비공개 초안 · 시작 지정 안 함 · 마감 지정 안 함" });
  expect(table.fields[4].value).toBe("[객관식] 어린 왕자가 떠나온 별은? · 보기: B612 / 지구 · 정답: B612");
  expect(table.fields[5].value).toBe("[서술형] 가장 기억에 남는 장면은?");
  const due = { ...spec, closeAt: "2026-12-20 18:00" };
  expect(activityCardTable({ boardName: "보드", spec: due, body: activityBody(due), publish: true }).fields[3].value).toMatch(/^바로 공개 · 시작 지정 안 함 · 마감 2026년 12월 20일.*18:00$/);

  const many = { kind: "survey", title: "만족도", questions: Array.from({ length: 12 }, (_, i) => ({ label: `질문 ${i + 1}`, type: "scale" })) };
  const big = activityCardTable({ boardName: "보드", spec: many, body: activityBody(many) });
  expect(big.fields).toHaveLength(12);
  expect(big.fields[11]).toMatchObject({ label: "그 밖", value: "문항 5개 더(활동 화면에서 봄)" });
});

test("활동 카드 문항에 말한 필수·선택이 보이고, 말하지 않은 문항은 표기 없음(#1787)", () => {
  const spec = {
    kind: "survey",
    title: "[피클 시험] 50R 혼합 활동",
    questions: [
      { label: "참여할 수 있나요?", type: "radio", options: ["예", "아니오"], required: true },
      { label: "하고 싶은 말", type: "textarea", required: false },
      { label: "남길 말", type: "text" },
    ],
  };
  const rows = activityCardTable({ boardName: "보드", spec, body: activityBody(spec) }).fields.slice(4);
  expect(rows.map((row) => row.value)).toEqual([
    "[객관식·필수] 참여할 수 있나요? · 보기: 예 / 아니오",
    "[서술형·선택] 하고 싶은 말",
    "[단답] 남길 말",
  ]);
});
