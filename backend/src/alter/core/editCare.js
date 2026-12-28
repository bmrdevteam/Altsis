/**
 * 정한 줄·문장 수, 정해 준 어긋난 값, 받는 곳이 둘로 적힌 메모. 연습 판마다 되풀이된 잘못을 턴 앞에서 알린다. No domain imports.
 */
const NUMBERS = "한|두|세|네|다섯|여섯".split("|");
const UNITS = "줄|문장".split("|");
const TAILS = "로|으로|씩".split("|");

/** 「세 줄로」·「딱 세 문장으로」·「두 문장씩」의 { size, unit, each }. 없으면 null. */
export const askedLines = (message) => {
  const text = String(message || "").replace(/\s+/g, "");
  for (const unit of UNITS) {
    for (const tail of TAILS) {
      const at = text.indexOf(`${unit}${tail}`);
      if (at < 1) continue;
      const before = text.slice(0, at);
      const said = Number(before.match(/\d+$/)?.[0]) || NUMBERS.findIndex((word) => before.endsWith(word)) + 1;
      if (said) return { size: said, unit, each: tail === TAILS[2] };
    }
  }
  return null;
};

/** 안건이 넷이면 네 줄을 쓰고 「세 줄로 줄였다」고 했고, 이미 세 문장인 사유를 「세 문장으로 줄였다」고 했다(2026-12-29 ch-08b·04b·23c). */
export const linesNote = (message) => {
  const asked = askedLines(message);
  if (!asked) return "";
  const { size, unit, each } = asked;
  const count = `${size}${unit}`;
  return `부탁한 수(${each ? "하나마다 " : ""}정확히 ${count})를 지키세요. 쓴 뒤 세어 맞춥니다.${each ? "" : ` 안건이나 항목이 그보다 많으면 비슷한 것을 묶어 모두 합쳐 그 수로 맞추고, 되묻지 않습니다. 앞 글이 이미 그 수이면 줄였다고 하지 말고, 이미 그 수라서 더 짧게 다듬었다고 말하세요.`}`;
};

const CHECK_COLUMN = "확인";
/** 어느 값이 맞는지 정해 준 뒤에도 「입력된 합 21 · 정정 필요」 칸이 남았다(ch-23c). */
export const settledNote = (columns = []) =>
  columns.some((name) => name.includes(CHECK_COLUMN))
    ? " 앞 표에서 확인을 부탁한 값을 이번 말이 정해 주면, 정해 준 값만 남기고 틀린 옛 값의 열과 확인 열은 빼세요. 고쳐 드릴지 다시 묻지 않습니다."
    : "";

const HONORED = "귀하";
const TO = "받는 곳";
const RECEIVER = "수신";
/** 받는 곳은 보건소인데 끝에 「건강증진센터장 귀하」라고 적힌 메모를 한쪽으로 쓰고 어긋남은 알리지 않았다(ch-05c, 다섯 판 모두). */
export const receiverNote = (message) => {
  const text = String(message || "");
  return text.includes(HONORED) && (text.includes(TO) || text.includes(RECEIVER))
    ? "받는 곳과 「귀하」 앞의 이름이 함께 적혀 있습니다. 두 이름의 기관이 다르면 글에는 받는 곳에 적힌 기관 하나만 쓰세요. 수신 줄도 맨 끝의 「귀하」 앞도 그 기관이고, 다른 이름은 글 어디에도 남기지 않습니다. 두 이름을 모두 들어 어느 쪽이 맞는지는 답에서 확인을 부탁하세요."
    : "";
};
