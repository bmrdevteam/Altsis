/**
 * 견본 스타일의 이름표. 색과 짜임은 화면(frontend/src/components/samples)이 갖고, 서버는 AI가 고를 수 있게 이름과 쓸 곳만 안다.
 * 화면의 스타일과 어긋나면 tests/services/sampleLooks.test.js가 떨어진다.
 */
const look = (id, name, fits) => Object.freeze({ id, name, fits });

/** 문서·발표·시트와 홈페이지에 함께 쓰는 것. 쓸 곳은 만드는 것마다 다르다: 가정통신문에 맞춘 말만 주면 발표와 시트는 늘 첫 줄을 고른다(2026-12-27 측정). */
const shared = (id, name, face, { doc, deck, sheet }) =>
  Object.freeze({ ...look(id, name, `${face}. ${doc}`), deck: `${face}. ${deck}`, sheet: `${face}. ${sheet}` });

export const DOC_LOOKS = Object.freeze([
  shared("indigo", "청람", "깊은 남색", {
    doc: "반듯하고 믿음직한 안내, 공문에 가까운 글",
    deck: "학교 보고, 총회, 입시와 진로 설명",
    sheet: "학교 예산과 결산, 공문에 붙이는 표",
  }),
  shared("dancheong", "단청", "녹청과 주홍의 띠", {
    doc: "격식 있는 초대, 행사, 전통",
    deck: "역사와 사회, 전통 음악과 미술, 기념행사",
    sheet: "행사 준비표, 축제와 대회 일정",
  }),
  shared("porcelain", "백자", "비운 여백과 가는 글씨", {
    doc: "차분하고 조용한 글, 상담",
    deck: "문학 감상, 도덕과 철학, 상담, 교사 연수",
    sheet: "상담과 관찰 기록, 명단, 글이 많은 표",
  }),
  shared("apricot", "살구", "둥근 살구색 면", {
    doc: "다정하고 밝은 글, 저학년, 체험",
    deck: "저학년 수업, 생물과 자연, 체험과 여행, 학급 이야기",
    sheet: "동아리와 학급 살림, 당번, 체험학습 준비",
  }),
  shared("grid", "모눈", "굵은 글씨와 검은 줄, 빨강 하나", {
    doc: "또렷한 공지, 모집",
    deck: "수학, 물리와 화학, 정보, 토론, 모집",
    sheet: "점수와 통계, 설문 결과, 물품 수량",
  }),
  shared("ink", "먹", "먹색 하나", {
    doc: "흑백으로 인쇄하는 글, 문학, 추모",
    deck: "흑백으로 나눠 줄 발표, 시와 글쓰기, 추모",
    sheet: "흑백으로 인쇄해 손으로 적는 표, 서명부",
  }),
]);

/** 홈페이지에만 있는 것 */
export const SITE_LOOKS = Object.freeze([
  ...DOC_LOOKS,
  look("press", "신문", "큰 제호와 기사 단. 소식이 많은 학교, 학급 신문"),
  look("study", "서재", "왼쪽 메뉴와 길게 흐르는 글. 차분한 학교 소개, 포트폴리오"),
  look("patch", "조각보", "구역마다 빛깔이 다른 천 조각. 따뜻한 공동체, 마을"),
  look("riso", "포스터", "두 가지 잉크의 큰 글씨. 축제, 공연, 모집"),
  look("forest", "숲길", "오솔길을 따라 내려가는 구역. 생태, 자연, 체험"),
  look("scrap", "스크랩북", "갈색 종이에 붙인 사진과 쪽지. 학급의 추억, 여행 기록"),
  look("chalk", "칠판", "칠판에 분필 그림과 손글씨. 학급, 수업"),
  look("window", "창문", "바탕 화면에 뜬 창들. 동아리, 컴퓨터, 게임"),
]);

/**
 * 고를 수 있는 스타일을 지시문에 싣는 꼴
 * @param {"fits"|"deck"|"sheet"} use 무엇을 만드는가(fits는 문서와 홈페이지)
 */
export const looksText = (looks, use = "fits") => looks.map((one) => `- ${one.id} (${one.name}): ${one[use]}`).join("\n");

export const findLook = (looks, value) => looks.find(({ id }) => id === value) ?? null;
