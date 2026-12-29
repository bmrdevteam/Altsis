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
// 끝 줄의 다른 이름을 문서에서 뺀 뒤에도 그 줄을 넣을지 두 번 되물었다(2026-12-29 ch-05c 네 판 중 둘).
const SETTLED_RECEIVER = "사용자가 받는 곳을 정해 주었습니다. 정해 준 이름만 쓰고, 앞에 나온 다른 기관 이름을 넣을지 다시 묻지 마세요.";
/** 받는 곳은 보건소인데 끝에 「건강증진센터장 귀하」라고 적힌 메모를 한쪽으로 쓰고 어긋남은 알리지 않았다(ch-05c, 다섯 판 모두). */
export const receiverNote = (message, prior = "") => {
  const text = String(message || "");
  if (!text.includes(TO) && !text.includes(RECEIVER)) return "";
  if (text.includes(HONORED)) return "받는 곳과 「귀하」 앞의 이름이 함께 적혀 있습니다. 두 이름의 기관이 다르면 글에는 받는 곳에 적힌 기관 하나만 쓰세요. 수신 줄도 맨 끝의 「귀하」 앞도 그 기관이고, 다른 이름은 글 어디에도 남기지 않습니다. 두 이름을 모두 들어 어느 쪽이 맞는지는 답에서 확인을 부탁하세요.";
  if (!prior) return "";
  // 받는 곳을 정해 준 다음 턴에 수신 줄만 보고 「고칠 곳이 없다」고 하고, 끝의 옛 이름은 세 가지로 되물었다(2026-12-29 ch-05c 네 판 중 둘).
  const left = String(prior || "").split("\n").map((line) => line.trim()).filter((line) => line.endsWith(HONORED) && !text.includes(line.slice(0, -HONORED.length).trim()));
  return left.length ? `사용자가 받는 곳을 정해 주었는데 앞 문서에는 다른 이름의 줄이 남아 있습니다: 「${left[0]}」. 되묻지 말고 이 줄도 정해 준 받는 곳으로 고친 문서를 내세요.` : SETTLED_RECEIVER;
};

const STEPS = "단계로";
const LEVEL = "수준";
/** 신청 방법을 세 단계로 바꾸라는데 셋째 단계가 「제출 방법: (추후 안내)」이거나 둘째와 셋째가 같은 제출이었다(ch-10b, 여러 판). */
export const stepsNote = (message) => {
  const text = String(message || "");
  return text.includes(STEPS) && !text.includes(LEVEL)
    ? "단계 수는 말한 수에 맞추고, 단계마다 읽는 사람이 차례로 할 서로 다른 행동 하나를 「~합니다」로 적으세요. 한 행동을 둘로 쪼개거나 빈칸(추후 안내)·안내 사항을 단계로 세지 않습니다. 받은 내용에 있는 행동(양식의 칸 쓰기, 보호자 확인·서명, 기한 안에 누구에게 내기)으로 채우면 셋이 됩니다."
    : "";
};

const UNSET = "추후|정보 없음|기입 필요|미정|확정".split("|");
/** 인원을 92명으로 정해 준 뒤에도 「참가 학생 수는 확정 후 다시 확인한다」가 남았다(ch-13c, 여러 판). */
export const filledNote = (message, prior) =>
  /\d/.test(String(message || "")) && UNSET.some((word) => String(prior || "").includes(word))
    ? "앞 문서에서 비워 둔 값을 이번 말이 알려 주면 그 칸만 채우지 말고, 값이 아직 없다는 전제로 쓴 다른 문장(「정해지면 다시 확인한다」)도 지우거나 고치세요."
    : "";
