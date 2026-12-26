/**
 * 견본 스타일의 이름표. 색과 짜임은 화면(frontend/src/components/samples)이 갖고, 서버는 AI가 고를 수 있게 이름과 쓸 곳만 안다.
 * 화면의 스타일과 어긋나면 tests/services/sampleLooks.test.js가 떨어진다.
 */
const look = (id, name, fits) => Object.freeze({ id, name, fits });

/** 문서와 홈페이지에 함께 쓰는 것 */
export const DOC_LOOKS = Object.freeze([
  look("indigo", "청람", "깊은 남색. 반듯하고 믿음직한 안내, 공문에 가까운 글"),
  look("dancheong", "단청", "녹청과 주홍의 띠. 격식 있는 초대, 행사, 전통"),
  look("porcelain", "백자", "비운 여백과 가는 글씨. 차분하고 조용한 글, 상담"),
  look("apricot", "살구", "둥근 살구색 면. 다정하고 밝은 글, 저학년, 체험"),
  look("grid", "모눈", "굵은 글씨와 검은 줄, 빨강 하나. 또렷한 공지, 모집"),
  look("ink", "먹", "먹색 하나. 흑백으로 인쇄하는 글, 문학, 추모"),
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

/** 고를 수 있는 스타일을 지시문에 싣는 꼴 */
export const looksText = (looks) => looks.map(({ id, name, fits }) => `- ${id} (${name}): ${fits}`).join("\n");

export const findLook = (looks, value) => looks.find(({ id }) => id === value) ?? null;
