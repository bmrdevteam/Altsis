/**
 * 수업에 둘 그림인지 꼬리표로 가린다. Pixabay의 안전 검색만으로는 모자란다
 * (2026-12-26 시험: 「햇빛 나뭇잎」의 첫 결과가 속옷 차림 사진이라 광합성 발표에 들어갔다).
 */
const REVEALING = Object.freeze([
  "란제리", "속옷", "비키니", "수영복", "누드", "나체", "알몸", "관능", "섹시", "에로", "유혹", "노출",
  "lingerie", "underwear", "bikini", "swimsuit", "nude", "naked", "sexy", "sensual", "erotic", "boudoir", "seductive", "topless",
]);
const PEOPLE = Object.freeze([
  "여성", "남성", "여자", "남자", "소녀", "소년", "사람", "인물", "모델", "얼굴", "초상", "아이", "어린이", "아기", "커플",
  "woman", "women", "man", "men", "girl", "boy", "people", "person", "portrait", "model", "face", "child", "children", "baby", "couple",
]);

const tagsOf = (raw) => String(raw || "").toLowerCase().split(",").map((tag) => tag.trim()).filter(Boolean);
/** 영어는 낱말째로(「human」의 man은 아니다), 한국어는 꼬리표 안 어디든 */
const inTag = (tag, word) => (/^[a-z]+$/.test(word) ? tag.split(/[^a-z]+/).includes(word) : tag.includes(word));
const tagged = (raw, words) => tagsOf(raw).some((tag) => words.some((word) => inTag(tag, word)));

export const isRevealing = (tags) => tagged(tags, REVEALING);
export const hasPeople = (tags) => tagged(tags, PEOPLE);

/**
 * 그림이 무엇인지 말해 주는 낱말. Pixabay는 그림 쪽 주소에 앞 꼬리표 몇 개만 적는다(…/photos/양치식물-녹색-잎-10014894/).
 * 꼬리표 전체에는 그림과 먼 말도 섞여 있어(2026-12-27 측정: 「급식」을 찾은 강아지 밥그릇, 「숲」을 찾은 화살표 표지판) 주소를 본다.
 */
const subjectsOf = ({ page, tags }) => {
  try {
    const slug = decodeURIComponent(new URL(page).pathname).toLowerCase().match(/\/([^/]+)-\d+\/?$/)?.[1];
    if (slug) return slug.split("-");
  } catch {
    // 쪽 주소가 없거나 못 읽으면 꼬리표로 본다
  }
  return tagsOf(tags);
};

/**
 * 찾은 차례를 지키며 어울리는 것부터: 사람이 나오지 않는 것, 찾은 낱말이 많이 맞는 것, 맨 앞 낱말(꼭 보여야 할 것)이 맞는 것.
 * 찾은 낱말이 그림의 주제에 하나도 없으면 뺀다. 엉뚱한 그림보다 그림 없는 쪽이 낫다.
 * 사람이 나온 그림은 찾은 낱말이 모두 꼬리표에 있을 때만 남긴다(「농부 밭」처럼 사람을 찾은 때).
 */
export const bestFirst = (hits, words) => {
  const asked = String(words).toLowerCase().split(/\s+/).filter(Boolean);
  return hits
    .map((hit, at) => {
      const [subjects, tags] = [subjectsOf(hit), tagsOf(hit.tags)];
      const shown = asked.map((word) => subjects.some((subject) => inTag(subject, word)));
      return { hit, at, people: !!hit.people, matched: shown.filter(Boolean).length, main: shown[0], all: asked.every((word) => tags.some((tag) => inTag(tag, word))) };
    })
    .filter(({ people, matched, all }) => matched > 0 && (!people || all))
    .sort((a, b) => Number(a.people) - Number(b.people) || b.matched - a.matched || Number(b.main) - Number(a.main) || a.at - b.at)
    .map(({ hit }) => hit);
};
