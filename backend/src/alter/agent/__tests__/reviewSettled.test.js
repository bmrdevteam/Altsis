/** 초안 검토가 앞 대화와 첨부 파일을 근거로 본다(#2852: 「더 짧게 표로」에 앞에서 정한 날짜가 「(추후 안내)」로 바뀜). */
import { worksOnGiven } from "../../core/givenMaterial.js";
import { reviewDraft } from "../reviewDraft.js";

const SAID = "날짜는 2027년 1월 14일 목요일로 잡아 줘. 출발은 오전 8시 30분, 복귀는 오후 4시로 바꾸고, '기대 효과' 항목은 빼 줘.";
const PRIOR = "[작성한 문서「직업체험 계획」. ⋯ 메뉴]\n# 직업체험 계획\n일시: 2027년 1월 14일(목)\n출발 시각: 오전 8시 30분\n복귀 시각: 오후 4시";
const history = [
  { role: "user", content: SAID },
  { role: "assistant", content: PRIOR },
];
const draft = {
  kind: "document",
  title: "1학년 직업체험 현장학습 계획",
  content: "# 직업체험 계획\n\n| 항목 | 내용 |\n|---|---|\n| 일시 | 2027년 1월 14일(목) |\n| 출발 | 08:30 |\n| 복귀 | 16:00 |\n| 이동 | 버스 |\n\n준비물은 필기구와 편한 신발입니다. 안전 교육은 출발 전에 합니다.",
};
const request = "전체를 더 짧게 줄이고 표로 정리해 줘.";
const wipe = { fixes: 1, notes: ["날짜"], edits: [{ find: "| 일시 | 2027년 1월 14일(목) |", replace: "| 일시 | (추후 안내) |" }] };

const review = async (settled) => {
  const seen = [];
  const out = await reviewDraft({ draft, request, generate: async (turn) => (seen.push(turn.messages[0].content), { text: JSON.stringify(wipe) }), facts: { settled, staticGate: false } });
  return { content: out.draft.content, prompt: seen[0] };
};

test("앞 대화에서 정한 날짜와 시각을 검토가 지우지 못한다", async () => {
  const { content, prompt } = await review({ history });
  expect(content).toBe(draft.content);
  expect(prompt).toContain("<settled>");
  expect(prompt).not.toContain("<unsourced>");
});

test("첨부 파일에 있는 값도 근거다. 어디에도 없으면 전처럼 지운다", async () => {
  expect((await review({ files: [{ name: "계획.hwp", text: `${SAID}` }] })).content).toBe(draft.content);
  const none = await review(undefined);
  expect(none.content).toContain("(추후 안내)");
  expect(none.prompt).toContain("<unsourced>");
});

test("근거가 모두 대화에 있으면 검토 모델을 부르지 않는다", async () => {
  const generate = jest.fn();
  await reviewDraft({ draft: { ...draft, title: "활동 정리", content: "일시는 2027년 1월 14일(목)이고 08:30에 출발해 16:00에 돌아옵니다. 버스로 이동하고 준비물은 필기구와 편한 신발입니다. 안전 교육은 출발 전에 합니다." }, request, generate, facts: { settled: { history } } });
  expect(generate).not.toHaveBeenCalled();
});

test("자료를 준 대화인지", () => {
  expect(worksOnGiven({ files: [{ text: "번호,이름" }] })).toBe(true);
  expect(worksOnGiven({ history: [{ role: "user", content: "정리해 줘\n가온 1\n나린 2" }] })).toBe(true);
  expect(worksOnGiven({ history })).toBe(false);
  expect(worksOnGiven({})).toBe(false);
});

describe("준 글을 고쳐 쓴 문서와 답이 알린 값(2026-12-26 teacher 측정)", () => {
  const old = "작년 계획서야. 올해 것으로 고쳐 줘. 나머지는 같아.\n1. 기간: 2026년 1월 5일(월) ~ 1월 23일(금), 주말 휴관\n2. 시간: 09:30 ~ 15:30\n3. 담당: 도서 담당 교사 1명, 도우미 학생 하루 2명\n4. 대출: 1인 5권, 14일\n5. 안전: 난방기 점검은 매일 09:00, 마칠 때 소등 확인\n6. 문의: 도서관 내선 204";
  const now = "# 겨울 방학 도서관 운영 계획\n1. 기간: 2027년 1월 4일(월) ~ 1월 22일(금), 주말 휴관\n2. 시간: 10:00 ~ 16:00\n3. 담당: 도서 담당 교사 1명, 도우미 학생 하루 2명\n4. 대출: 1인 5권, 14일\n5. 안전: 난방기 점검은 매일 09:00, 마칠 때 소등 확인\n6. 문의: 도서관 내선 204";
  const promptOf = async (request, facts) => {
    const seen = [];
    await reviewDraft({ draft: { kind: "document", title: "도서관 운영 계획", content: now }, request, generate: async (turn) => (seen.push(turn.messages[0].content), { text: '{"fixes":0}' }), facts: { staticGate: false, ...facts } });
    return seen[0];
  };
  test("준 글에 없던 항목(목적·대상)을 채우라고 하지 않는다", async () => {
    expect(await promptOf(old)).not.toContain("<missing>");
    expect(await promptOf("겨울 방학 도서관 운영 계획 써 줘")).toContain("<missing>");
  });
  test("사용자에게 보이는 답을 검토에 함께 준다", async () => {
    expect(await promptOf(old, { told: "사진 수집 담당은 다온으로 적었습니다." })).toContain("<told>\n사진 수집 담당은 다온으로");
  });
});
