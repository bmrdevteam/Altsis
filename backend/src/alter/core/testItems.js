/**
 * 문항·활동지의 짜임. No domain imports.
 * 채점에서 판마다 되풀이된 잘못이다(2026-12-29 chain 여섯 판): 오지선다를 부탁했는데 보기가 넷이고, 「바르게 나타낸 것은?」에 맞는 보기가 둘이고,
 * 「미지수 정하기」 칸 바로 앞에 「큰 수를 x라 하면」이라고 답을 적었다.
 */
const CIRCLED = "①②③④⑤⑥⑦⑧⑨";
const PICK = "지선다";
const SAID = Object.freeze({ 삼: 3, 사: 4, 오: 5, 3: 3, 4: 4, 5: 5 });
/** 이보다 짧은 덩어리는 해설이 보기를 짚은 것이다(「①·②는 경도」). */
const RUN_MIN = 3;

/** 부탁한 보기 수(「오지선다」 5). 말하지 않았거나 두 가지를 말했으면 0. */
export const askedOptions = (request) => {
  const text = String(request || "");
  const found = new Set(text.split(PICK).slice(0, -1).map((before) => SAID[before.trimEnd().slice(-1)]).filter(Boolean));
  return found.size === 1 ? [...found][0] : 0;
};

/** ①부터 차례로 이어지는 덩어리들의 길이. */
const optionRuns = (content) => {
  const runs = [];
  let last = -1;
  for (const char of String(content || "")) {
    const at = CIRCLED.indexOf(char);
    if (at < 0) continue;
    if (at === 0) runs.push(1);
    else if (at === last + 1 && runs.length) runs[runs.length - 1] += 1;
    last = at;
  }
  return runs.filter((size) => size >= RUN_MIN);
};

/** 보기 수가 부탁과 다르면 돌려보낼 말, 아니면 "". */
export const optionMiss = (request, content) => {
  const asked = askedOptions(request);
  const wrong = asked ? optionRuns(content).filter((size) => size !== asked) : [];
  return wrong.length ? `사용자는 보기 ${asked}개인 객관식을 부탁했는데 보기가 ${[...new Set(wrong)].join("개·")}개인 문항이 ${wrong.length}개 있습니다. 문항마다 보기를 ①부터 ${CIRCLED[asked - 1]}까지 맞추고, 맞는 보기가 하나뿐인지 다시 본 뒤 문서 전체로 다시 부르세요.` : "";
};

const ITEM = "문항";
const CHOICE_ITEM = "객관식";
const SHEETS = Object.freeze({ work: "활동지", study: "학습지" });
const ONE_KEY =
  "객관식은 문항마다 발문만 보고 맞는 보기가 하나뿐이어야 합니다. 정답이 아닌 보기를 하나씩 발문에 대어 보고, 그것도 맞는 말이면 발문에 조건을 더하거나(「우리나라의 위치를」) 보기를 바꾸세요. 발문이나 다른 문항이 답을 알려 주지 않게 하고, 정답 번호는 고루 둡니다.";
const OPEN_BLANK =
  "학생이 채울 칸의 답을 그 칸이나 바로 앞 줄에 적지 마세요. 「미지수 정하기」 칸이면 「큰 수를 x라 하면」이라고 정해 주지 말고 「무엇을 x로 둘까요? ____」처럼 묻기만 합니다. 예시가 필요하면 문제와 다른 보기로 하나만 듭니다.";

/** 문항이나 활동지를 말한 턴의 안내. 아니면 "". */
export const testItemsNote = (message) => {
  const text = String(message || "");
  const items = askedOptions(text) > 0 || text.includes(CHOICE_ITEM) || text.includes(ITEM);
  return [items ? ONE_KEY : "", Object.values(SHEETS).some((word) => text.includes(word)) ? OPEN_BLANK : ""].filter(Boolean).join("\n");
};
