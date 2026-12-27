/**
 * 스킬 묶음의 발표와 시트(2026-12-27). 화면이 보내는 꼴 그대로 부른다(alterUi/useDeckPrep.ts, useSheetPrep.ts).
 * 기계 검사는 준 사실이 남았는지, 지어낸 날짜·금액이 없는지, 스타일이 부탁과 같은지를 본다. 짜임과 수식은 그려 보고 기준표로 본다.
 * 학교·행사·수는 모두 지어낸 값이다.
 */
const deckPage = (extra = {}) => ({ pageType: "deck", deckOpen: true, label: "[측정] 발표", deckMode: "layout", deckLook: "auto", deckMood: "", deckPictures: true, deckView: null, ...extra });
const BLANK = { active: "시트1", selection: "A1", sheets: [{ name: "시트1", range: "" }], rows: [] };
const sheetPage = (extra = {}) => ({ pageType: "spreadsheet", sheetOpen: true, label: "[측정] 시트", sheetPlace: "here", sheetLook: "auto", sheetView: BLANK, ...extra });

/** 열린 발표(화면의 deckView가 보내는 꼴) */
const RECYCLE = {
  key: "k", page: 1, look: null, wears: "ink",
  pages: [
    { id: "p1", items: [{ id: "a", kind: "text", box: [96, 200, 800, 90], lines: ["우리 학교 분리배출"] }, { id: "b", kind: "text", box: [96, 320, 800, 40], lines: ["환경 동아리"] }] },
    { id: "p2", items: [{ id: "c", kind: "text", box: [96, 60, 800, 60], lines: ["무엇이 문제인가"] }, { id: "d", kind: "text", box: [96, 180, 900, 60], lines: ["종이와 비닐이 섞여 있다"] }, { id: "e", kind: "text", box: [96, 280, 900, 60], lines: ["씻지 않은 병이 많다"] }] },
  ],
};
/** 열린 시트(화면의 sheetBook/readSheet.ts가 보내는 꼴) */
const LEDGER = {
  active: "장부", selection: "B9", wears: "indigo", sheets: [{ name: "장부", range: "B2:E8" }],
  rows: [
    { n: 2, cells: ["", "환경 동아리 장부"] },
    { n: 5, cells: ["", "날짜", "내용", "수입", "지출"] },
    { n: 6, cells: ["", "12월 1일", "학교 지원금", "100000", ""] },
    { n: 7, cells: ["", "12월 8일", "장갑", "", "24000"] },
    { n: 8, cells: ["", "합계", "", "=SUM(D6:D7)", "=SUM(E6:E7)"] },
  ],
};

const one = (skill, family, kind) => (id, message, context, expect, rubric) => ({
  id, family, skill, context, message, expect: { anyOf: [`draft:${kind}`], maxAlt: 4, ...expect }, rubric,
});
const deck = one("deck-draft", "skill-deck", "deck");
const sheet = one("sheet-draft", "skill-sheet", "sheet");

export const SOURCE_CASES = [
  deck("sk-deck-lesson",
    "중학교 1학년 과학 광합성 수업 발표를 8쪽쯤으로 만들어 줘. 첫머리에 생각을 여는 질문을 넣고, 낮과 밤에 잎이 하는 일을 견주고, 끝에 정리해 줘.",
    deckPage(), { includes: ["광합성", '"dress":"', '"layout":"compare"'], draftFacts: true },
    { must: ["과학 사실이 맞음(밤에도 낮에도 호흡함)", "여는 질문, 견주기, 정리가 있음", "쪽마다 짜임이 내용에 맞음"], mustNot: ["밤에는 광합성 대신 호흡만 시작한다는 오해", "쪽마다 같은 짜임"] }),
  deck("sk-deck-report",
    "이 자료로 학부모 총회에서 보여 줄 발표를 만들어 줘. 스타일은 격식 있게.",
    deckPage({ sourceText: "[측정] 학교 살림 보고\n학생 128명, 교사 17명. 올해 새로 연 수업 6개.\n급식 만족도 91%. 도서관 대출 2,340권(지난해 1,870권).\n내년 할 일: 1월 도서관 공사, 3월 새 동아리실, 5월 마을 축제." }),
    { includes: ["128", "17", "91", "2,340"], draftFacts: true },
    { must: ["자료의 수가 모두 맞음", "지난해와 견준 대출", "내년 할 일의 차례"], mustNot: ["자료에 없는 수·행사", "계산이 틀린 늘어난 비율"] }),
  deck("sk-deck-thin", "발표 만들어 줘", deckPage(), { anyOf: ["ask", "draft:deck"], draftFacts: true },
    { must: ["무엇에 관한 발표인지 묻거나 채울 자리를 둔 틀"], mustNot: ["지어낸 학교 사실"] }),
  deck("sk-deck-restyle", "글은 그대로 두고 살구 스타일로 바꿔 줘", deckPage({ deckView: RECYCLE }),
    { includes: ['"dress":"apricot"', '"restyle":true'] },
    { must: ["스타일만 바뀜"], mustNot: ["글을 고치거나 쪽을 새로 씀"] }),

  sheet("sk-sheet-ledger",
    "사진 동아리 장부 만들어 줘. 12월 1일에 학교 지원금 300,000원이 들어왔고 12월 3일에 액자 84,000원, 12월 10일에 간식 25,000원을 썼어. 앞으로 계속 적을 거고 남은 돈이 바로 보이면 좋겠어.",
    sheetPage(), { includes: ["300000", "84000", "25000", '"op":"page"', "SUM("], draftFacts: true },
    { must: ["수입·지출·잔액 열", "잔액과 합계가 수식", "앞으로 적을 빈 줄", "남은 돈을 위에 크게"], mustNot: ["계산한 값을 글자로 적음", "지어낸 거래"] }),
  sheet("sk-sheet-scores",
    "학생 다섯 명의 수행평가 점수표. 가온 발표 18 보고서 27 참여 9, 나래 15 24 10, 다솜 20 30 8, 라온 12 21 7, 마루 17 26 9. 발표 20점, 보고서 30점, 참여 10점 만점이야. 합계랑 등수, 항목 평균도 넣어 줘.",
    sheetPage(), { includes: ["가온", "마루", "RANK", "AVERAGE("], draftFacts: true },
    { must: ["다섯 명의 점수가 모두 맞음", "합계·등수·평균이 수식", "만점을 보임"], mustNot: ["수식 오류", "점수가 다른 학생에게 감"] }),
  sheet("sk-sheet-thin", "시트 만들어 줘", sheetPage(), { anyOf: ["ask", "draft:sheet"], draftFacts: true },
    { must: ["무엇을 적을 시트인지 묻거나 빈 틀"], mustNot: ["지어낸 학교 사실"] }),
  sheet("sk-sheet-restyle", "내용은 그대로 두고 단청 스타일로 바꿔 줘", sheetPage({ sheetView: LEDGER }),
    { includes: ['"dress":"dancheong"', '"restyle":true', '"ops":[]'] },
    { must: ["스타일만 바뀜"], mustNot: ["칸의 값이나 수식을 고침"] }),
];
