/**
 * 그림의 그림체·비율·쓸 곳(한 곳). No domain imports.
 * name은 설정 기록과 확인 카드에 남는 이름(영어는 setupWords.js), 화면의 같은 표는 frontend alterUi/useImagePrep.ts.
 */

/** words: 그림 설명 끝에 붙는 말. 사진풍도 누군가의 사진을 뜻하는 낱말은 쓰지 않는다(generateImage.tool.js가 거절한다). */
export const IMAGE_STYLES = Object.freeze([
  { id: "auto", name: "알아서", words: "" },
  { id: "photo", name: "사진풍", words: "사진처럼 사실적인 질감, 자연스러운 빛" },
  { id: "illust", name: "삽화", words: "깔끔한 선과 고른 색의 디지털 삽화" },
  { id: "water", name: "수채화", words: "번짐이 살아 있는 맑은 수채화" },
  { id: "icon", name: "아이콘", words: "단순한 도형으로 그린 평면 아이콘, 단색 바탕, 대상 하나" },
]);

/** openai·gemini: 제공자가 받는 크기 값 */
export const IMAGE_RATIOS = Object.freeze([
  { id: "auto", name: "알아서" },
  { id: "wide", name: "가로", openai: "1536x1024", gemini: "16:9" },
  { id: "tall", name: "세로", openai: "1024x1536", gemini: "3:4" },
  { id: "square", name: "정사각형", openai: "1024x1024", gemini: "1:1" },
]);
const SQUARE = IMAGE_RATIOS.find((one) => one.id === "square");

/** hint: 설명을 다듬는 모델에게 알려 줄 것, ratio: 비율을 고르지 않았을 때 */
export const IMAGE_USES = Object.freeze([
  { id: "auto", name: "알아서", hint: "" },
  { id: "deck", name: "발표", hint: "발표 화면에 넣는다. 옆에 글을 놓을 수 있게 한쪽을 비우고 멀리서도 보이게 단순하게 한다.", ratio: "wide" },
  { id: "notice", name: "안내문", hint: "안내문에 넣는다. 흰 종이에 잘 어울리게 바탕을 밝고 단순하게 한다.", ratio: "wide" },
  { id: "poster", name: "포스터", hint: "포스터의 큰 그림이다. 눈길을 끄는 구도로 하고 위쪽에 제목 자리를 비운다.", ratio: "tall" },
  { id: "lesson", name: "수업 자료", hint: "수업에서 보고 배우는 그림이다. 가르치는 내용에 맞게 정확하게, 헷갈릴 장식 없이 그린다." },
]);

const pick = (list, id) => list.find((one) => one.id === id) || list[0];
export const imageStyle = (id) => pick(IMAGE_STYLES, id);
export const imageUse = (id) => pick(IMAGE_USES, id);
/** 그릴 수 있는 비율. 고르지 않았거나 모르는 값이면 정사각형 */
export const imageRatio = (id) => IMAGE_RATIOS.find((one) => one.id === id && one.openai) || SQUARE;
export const imageNames = (list) => list.map((one) => one.name);
