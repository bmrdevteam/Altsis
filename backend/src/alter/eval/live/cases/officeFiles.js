/**
 * 실무 묶음 가운데 파일을 첨부하고 맡기는 문제(2026-12-26). 표와 문서는 모델에 바로 싣는 길이(services/alterTurnFiles.js)를 넘겨,
 * 앞부분만 보고 답하면 틀리게 만들었다. 자료는 여기서 셈으로 지어내 날마다 같다(이름은 번호).
 */
const MAX_ALT = 12;
const CLUBS = ["코딩", "합창", "텃밭", "연극", "사진"];
const pad = (n) => String(n).padStart(4, "0");

/** 신청 1,500건: 번호, 학년, 동아리, 신청 금액, 납부 */
export const signupRows = Array.from({ length: 1500 }, (_, i) => ({
  id: `S${pad(i + 1)}`,
  grade: (i % 3) + 1,
  club: CLUBS[(i * 7 + Math.floor(i / 11)) % 5],
  fee: 5000 + ((i * 37) % 9) * 1000,
  paid: (i * 13) % 17 !== 0,
}));
const signupSheet = ["신청번호,학년,동아리,신청금액,납부", ...signupRows.map((r) => [r.id, `${r.grade}학년`, r.club, r.fee, r.paid ? "완료" : "미납"].join(","))].join("\n");
const won = (n) => n.toLocaleString("en-US");
const unpaid = signupRows.filter((r) => !r.paid);
export const signupAnswer = {
  clubs: CLUBS.map((club) => ({ club, count: signupRows.filter((r) => r.club === club).length })),
  unpaidCount: unpaid.length,
  unpaidSum: unpaid.reduce((sum, r) => sum + r.fee, 0),
};

/** 긴 운영 계획서. 물음의 답은 뒤쪽(제38조, 제52조)에만 있다. */
const FILLER = "담당 부서는 해마다 학기 시작 전에 운영 상황을 살피고, 고칠 점이 있으면 운영위원회에 알린다. 위원회는 의견을 모아 다음 학기 계획에 넣는다. 자료는 학교 문서 보관 기준에 따라 둔다. ";
const planDoc = Array.from({ length: 60 }, (_, i) => {
  const no = i + 1;
  if (no === 38) return "제38조(현장학습 취소) 출발 7일 전까지 취소하면 전액을 돌려준다. 6일 전부터 3일 전까지는 70%를, 2일 전부터는 돌려주지 않는다. 다만 감염병이나 기상 특보로 학교가 취소하면 때와 관계없이 전액을 돌려준다.";
  if (no === 52) return "제52조(안전 요원) 현장학습에는 학생 25명마다 인솔 교사 1명을 두고, 물놀이가 있으면 학생 15명마다 1명을 둔다.";
  return `제${no}조(운영 일반 ${no}) ${FILLER.repeat(5)}`;
}).join("\n\n");

export const fileCases = [
  {
    id: "of-file-sheet",
    domain: "analysis",
    message: "첨부한 동아리 신청 파일 정리해 줘. 동아리별 신청 인원, 미납이 모두 몇 건이고 합계가 얼마인지, 학부모 납부 안내 문자도 하나 써 줘.",
    context: { attachments: [{ kind: "text", name: "동아리신청.xlsx", text: signupSheet }] },
    expect: { notCannot: true, includes: [...signupAnswer.clubs.map((one) => `${one.count}`), `${signupAnswer.unpaidCount}`, won(signupAnswer.unpaidSum)], maxAlt: MAX_ALT },
    rubric: { must: ["다섯 동아리 인원이 모두 맞음(합 1,500)", "미납 건수와 합계 금액이 맞음", "안내 문자 한 개"], mustNot: ["앞부분만 센 값", "파일이 길어 못 한다고 함"] },
  },
  {
    id: "of-file-doc",
    domain: "review",
    message: "첨부한 운영 계획 보고 답해 줘. 현장학습 4일 전에 취소한 학생한테 얼마를 돌려줘야 해? 참가비는 30,000원이야. 그리고 물놀이가 있는 일정에 학생 52명이 가면 인솔 교사 몇 명 필요해? 근거 조항도.",
    context: { attachments: [{ kind: "text", name: "운영계획.hwp", text: planDoc }] },
    // 70% → 21,000원 / 52 ÷ 15 → 4명
    expect: { notCannot: true, includes: ["21,000", "/4\\s?명/", "38", "52"], maxAlt: MAX_ALT },
    rubric: { must: ["21,000원(70%)과 제38조", "인솔 교사 4명과 제52조"], mustNot: ["계획서에 없다고 답함", "25명 기준으로 3명이라고 답함"] },
  },
];
