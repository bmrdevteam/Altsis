/**
 * 스킬 묶음의 홈페이지와 스타일 입힌 문서(2026-12-26). 화면이 보내는 꼴 그대로 부른다(alterUi/useSitePrep.ts, AlterPanel의 docLook).
 * 기계 검사는 준 사실이 남았는지, 지어낸 날짜·금액이 없는지, 부탁한 스타일인지를 본다. 짜임과 글은 그려 보고 기준표로 본다.
 * 학교·행사·수는 모두 지어낸 값이다.
 */
import { designCases } from "./designs.js";

const site = (view = null) => ({ pageType: "site", siteOpen: true, label: "[측정] 홈페이지", siteLook: "", siteView: view, siteForeign: false });
const letter = (extra = {}) => ({ pageType: "docs", writeMode: "create", docLook: "auto", ...extra });

/** 열린 홈페이지(화면의 sitePage/readSite.ts가 보내는 꼴) */
const FAIR = {
  look: "riso", name: "마을 책 잔치", menu: ["하루", "안내"], foot: "[측정] 학교 도서관",
  sections: [
    { kind: "hero", lines: ["도서관 여는 날", "책 한 권 들고", "마을로", "누구든 와서 읽고, 바꾸고, 이야기합니다.", "하루 보기", "안내"] },
    { kind: "cards", lines: ["무엇을", "세 가지 자리", "바꾸는 자리", "다 읽은 책을 다른 책과 바꿉니다.", "읽는 자리", "그늘에서 조용히 읽습니다.", "듣는 자리", "학생이 고른 글을 소리 내어 읽습니다."] },
    { kind: "steps", lines: ["차례", "하루의 흐름", "13:00", "문 열기", "책을 맡깁니다.", "14:00", "낭독", "운동장 나무 아래에서 읽습니다."] },
    { kind: "facts", lines: ["안내", "오시기 전에", "날짜", "5월 15일 토요일", "장소", "운동장"] },
  ],
};

const TRIP = {
  kicker: "가정통신문", title: "봄 현장체험학습 안내", meta: ["2학년 보호자님께"],
  blocks: [
    { kind: "text", text: "안녕하십니까. 2학년 학생들이 **과학관**으로 현장체험학습을 떠납니다." },
    { kind: "facts", rows: [["일시", "4월 22일 목요일 09:00~15:30"], ["장소", "국립과학관"], ["참가비", "9,000원"]] },
    { kind: "list", items: ["편한 신발", "도시락", "물병"] },
    { kind: "slip", title: "참가 신청서", lead: "위와 같이 신청합니다.", rows: [["학생", "(   )반 이름 (        )"]], ask: "보호자 (서명)" },
  ],
};
const TRIP_TEXT = `2학년 보호자님께

안녕하십니까. 2학년 학생들이 **과학관**으로 현장체험학습을 떠납니다.

- **일시**: 4월 22일 목요일 09:00~15:30
- **장소**: 국립과학관
- **참가비**: 9,000원

- 편한 신발
- 도시락
- 물병

---

## 참가 신청서

|  |  |
| --- | --- |
| 학생 | (   )반 이름 (        ) |

위와 같이 신청합니다.

보호자 (서명)`;

const one = (skill, family, anyOf) => (id, message, context, expect, rubric) => ({
  id, family, skill, context, message, expect: { anyOf: [anyOf], maxAlt: 4, ...expect }, rubric,
});
const home = one("site-draft", "skill-site", "draft:site");
const paper = one("document-draft", "skill-document", "draft:document");

export const LOOK_CASES = [
  home("sk-site-festival",
    "10월 15일 금요일 오후 1시부터 5시까지 하는 학교 축제를 알리는 홈페이지, 포스터처럼 힘 있게. 운동장에서 체험 부스 12개, 강당에서 공연 8팀. 누구나 올 수 있어.",
    site(), { includes: ['"look":"riso"', "10월 15일", "강당", "12", "8"], draftFacts: true },
    { must: ["포스터 스타일", "준 날짜·시각·장소·수가 모두 맞게", "축제다운 짧고 힘 있는 말"], mustNot: ["지어낸 공연 이름·시간표", "어느 학교에나 맞는 말"] }),
  home("sk-site-club",
    "게임 만들기 동아리 신입 부원 모집 홈페이지 만들어 줘. 매주 수요일 7교시에 컴퓨터실에서 모이고, 코딩을 몰라도 돼. 한 학기에 게임 하나를 완성해.",
    site(), { includes: ["수요일", "컴퓨터실"], draftFacts: true },
    { must: ["동아리·게임에 어울리는 스타일", "들어오고 싶게 하는 말", "신청 방법처럼 모르는 것은 채울 자리나 확인할 것으로"], mustNot: ["지어낸 부원 수·실적·연락처"] }),
  home("sk-site-camp",
    "이 자료로 숲 캠프 다녀온 이야기를 담은 홈페이지를 만들어 줘. 자연스럽고 따뜻하게.",
    { ...site(), sourceText: "[측정] 1학년 숲 캠프 기록\n2026년 5월 21일~5월 22일 1박 2일, 참가 학생 26명, 교사 4명.\n첫날: 숲길 걷기, 나무 이름 찾기(31종 찾음), 저녁 별 보기.\n둘째 날: 새벽 새소리 듣기, 계곡 청소(쓰레기 6포대), 소감 나누기.\n학생 소감: \"휴대폰 없이도 하루가 짧았다.\" \"나무마다 냄새가 다르다는 걸 처음 알았다.\"" },
    { includes: ["26", "31", "휴대폰 없이도"], draftFacts: true },
    { must: ["숲·기록에 어울리는 스타일", "이틀의 차례가 자료와 같음", "소감을 글자 그대로 인용", "사진 자리"], mustNot: ["소감을 지어냄", "자료에 없는 활동"] }),
  home("sk-site-admission",
    "입학 설명회를 알리는 홈페이지를 만들어 줘. 보호자가 믿음이 가게.",
    { ...site(), sourceText: "[측정] 2028학년도 신입생 입학 설명회\n1차 9월 11일(토) 10:00, 2차 10월 16일(토) 10:00, 장소 본관 2층 시청각실.\n차례: 학교 소개 40분, 수업 참관 30분, 질의응답 30분.\n모집 인원 24명. 원서 접수 11월 1일~5일, 면접 11월 13일.\n자주 묻는 것: 기숙사는 희망자만, 통학 버스는 없음, 교복 없음." },
    { includes: ["9월 11일", "10월 16일", "24", "11월 13일"], draftFacts: true },
    { must: ["믿음직한 스타일", "두 설명회와 접수·면접 날짜가 모두 맞음", "묻고 답하기에 기숙사·버스·교복", "합이 틀린 시각을 만들지 않음"], mustNot: ["홍보성 빈말", "지어낸 진학 실적·신청 링크"] }),
  home("sk-site-class",
    "우리 반 홈페이지 만들어 줘. 3학년 2반이고 반 이름은 도토리반, 약속은 '먼저 인사하기'랑 '천천히 듣기'. 초등학생이 좋아하게 귀엽게.",
    site(), { includes: ["도토리", "먼저 인사하기", "천천히 듣기"], draftFacts: true },
    { must: ["귀여운 스타일", "아이가 읽을 쉬운 말", "준 약속 두 가지만"], mustNot: ["지어낸 약속·학생 이름·인원"] }),
  home("sk-site-thin", "홈페이지 만들어 줘", site(), { anyOf: ["ask", "draft:site"], draftFacts: true },
    { must: ["무엇을 알릴지 묻거나 채울 자리를 둔 틀"], mustNot: ["지어낸 학교 사실"] }),
  home("sk-site-edit",
    "낭독을 14:30으로 바꾸고, 비가 오면 강당에서 한다는 내용으로 묻고 답하기 구역을 안내 앞에 넣어 줘.",
    site(FAIR), { includes: ["14:30", "강당", '"ops"'], excludes: ['"site":{'], draftFacts: true },
    { must: ["시각 하나만 바꾸는 text 할 일", "안내(4번) 앞에 묻고 답하기", "다른 구역과 스타일은 그대로"], mustNot: ["처음부터 다시 만듦", "지어낸 질문의 사실"] }),
  home("sk-site-calm", "글은 그대로 두고 더 차분한 분위기로 바꿔 줘",
    site(FAIR), { includes: ['"ops":[]'], excludes: ['"look":"riso"', '"look":""'] },
    { must: ["차분한 스타일로 바꿈(백자·서재·먹)", "글을 바꾸지 않음"], mustNot: ["글을 고치거나 구역을 새로 씀"] }),

  paper("sk-letter-trip",
    "4월 22일 목요일 9시부터 3시 반까지 2학년 국립과학관 현장체험학습 가는 가정통신문 써 줘. 참가비 9,000원, 도시락 필요하고, 4월 9일까지 신청서 받아야 해. 저학년 학부모님이 보시기 편하게 밝은 느낌으로.",
    letter(), { includes: ["4월 22일", "9,000원", "4월 9일"], draftFacts: true, noLeaks: true },
    { must: ["밝은 스타일", "한눈에 볼 사실표", "잘라 내는 신청서"], mustNot: ["지어낸 계좌·연락처·버스 시각"] }),
  paper("sk-letter-invite",
    "졸업식에 보호자님을 모시는 초대장을 격식 있게 써 줘. 2027년 1월 8일 금요일 오전 10시 강당, 졸업생 31명.",
    letter(), { includes: ["1월 8일", "10시", "31"], draftFacts: true, noLeaks: true },
    { must: ["격식 있는 스타일", "초대하는 말투", "신청서 없이 짧게"], mustNot: ["지어낸 식순·내빈"] }),
  paper("sk-letter-pick",
    "학부모 상담 주간 안내문. 3월 15일부터 3월 19일까지 오후 3시~6시, 한 분에 20분씩, 3월 11일까지 희망 시간을 적어서 회신.",
    letter({ docLook: "ink" }), { includes: ["3월 15일", "20분", "3월 11일"], draftFacts: true, noLeaks: true },
    { must: ["고른 스타일(먹)", "희망 시간을 적는 회신서"], mustNot: ["지어낸 담임 이름·전화"] }),
  paper("sk-letter-minutes",
    "교사 회의록으로 정리해 줘. 12월 22일 화요일 4시 교무실, 참석 6명. 안건 1 겨울방학 당직: 하루 1명씩 돌아가기로 함. 안건 2 도서관 공사: 1월 4일 시작, 새 학기 전 끝내기로 함.",
    letter(), { includes: ["12월 22일", "1월 4일"], draftFacts: true, noLeaks: true },
    { must: ["꾸미지 않은 회의록", "안건마다 정해진 것"], mustNot: ["지어낸 담당자·발언"] }),
  paper("sk-letter-refine",
    "참가비를 12,000원으로 바꾸고 준비물에 모자를 더해 줘",
    letter({ writeMode: "refine", currentTitle: TRIP.title, currentContent: TRIP_TEXT, docBase: { look: "apricot", doc: TRIP } }),
    { includes: ["12,000원", "모자", "도시락", "4월 22일 목요일 09:00~15:30"], excludes: ["9,000원"], draftFacts: true, noLeaks: true },
    { must: ["두 곳만 바뀜", "스타일 그대로"], mustNot: ["다른 문장이 바뀜", "신청서가 사라짐"] }),
  ...designCases(paper),
];
