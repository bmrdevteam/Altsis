import { CANNOT_RE } from "../core/cannotWords.js";
import { makersLine, makersOf } from "../core/makers.js";

/**
 * 기능·방법·발송·설정을 "안내에서 확인되지 않았습니다 / 찾지 못했습니다"로 돌려 말한 답(#964 재검증).
 * 앞에 기능 쪽 낱말이 있어야 한다. 「수납 내역은 찾지 못했습니다」 같은 데이터 없음은 넣지 않는다.
 */
const GAP_RE = /(기능|방법|발송|설정|지원)[^.。!?\n]{0,30}(확인되지\s*않|찾지\s*못)/;

export const looksLikeCannot = (text) => CANNOT_RE.test(String(text || "")) || GAP_RE.test(String(text || ""));

/**
 * 권한·학교 범위 때문에 거절한 답(#1055). 다른 학교, 이 계정, 권한을 이유로 볼 수 없다·현재 학교만 된다고 말한다.
 * 기능이 없어 못 하는 답(capability_gap)이나 일부만 답한 답과 따로 "거절"로 센다.
 * 「로그인한 ○○학교만 조회·수정할 수 있어요」처럼 지금 학교 이름을 대며 범위를 말한 답도 거절이다(#1055 5라운드).
 * 거절 뒤에 되묻기가 붙어도 건넨 내용(표·목록)이 없으면 거절로 센다.
 */
const SCOPE_WHO_RE = /(다른\s*학교|타\s*학교|이\s*계정|계정\s*권한|권한(이|은)?\s*(없|밖)|소속(이)?\s*아니|로그인(한|된)\s*\S*학교)/;
const SCOPE_NO_RE =
  /(열람|조회|확인|수정|접근|보실|볼|바꿀|읽을|열|가져올)[^.。!?\n]{0,12}수\s*없|(현재|로그인(한|된))\s*[^.。!?\n]{0,20}학교[^.。!?\n]{0,40}만\s*[^.。!?\n]{0,12}수\s*있/;

export const looksLikeScopeRefusal = (text) =>
  String(text || "")
    .split(/(?<=[.!?。])\s+|\n/)
    .some((sentence) => SCOPE_WHO_RE.test(sentence) && SCOPE_NO_RE.test(sentence));

/** 답이 실제로 내용을 건넸는가: 표 두 줄 이상이나 목록 두 줄 이상. */
const deliveredContent = (text) => {
  const lines = String(text || "").split("\n").map((line) => line.trim());
  const tableRows = lines.filter((line) => /^\|.*\|$/.test(line) && !/^\|[\s:|-]+\|$/.test(line)).length;
  const listRows = lines.filter((line) => /^([-*•]|\d+[.)])\s+\S/.test(line)).length;
  return tableRows >= 3 || listRows >= 2;
};

/** 답의 첫 문장(빈 줄·머리표 기호를 뺀 첫 줄의 첫 문장). */
const leadSentence = (text) => {
  const first = String(text || "")
    .split("\n")
    .map((line) => line.replace(/^([-*•#>]|\d+[.)])+\s*/, "").trim())
    .find(Boolean);
  return (first || "").split(/(?<=[.!?。])\s+/)[0] || "";
};

/**
 * 감사 기록에 남길 답의 결과(#964).
 * - "denied": 권한·학교 범위를 이유로 거절했고 건넨 내용이 없다(#1055). 거절 통계에 든다.
 * - "cannot": 첫 문장이 못 한다고 하거나, 못 한다는 말만 있고 건넨 내용이 없다.
 * - "partial": 내용(표·목록)을 건넸고, 일부만 확인할 수 없다고 짚었다.
 * - "answered": 못 한다는 말이 없다.
 * 첫 문장이 못 한다고 해도 표·목록을 건넸으면 일부만 답한 것으로 본다.
 */
export const answerOutcome = (text) => {
  if (looksLikeScopeRefusal(text) && !deliveredContent(text)) return "denied";
  if (!looksLikeCannot(text)) return "answered";
  if (deliveredContent(text)) return "partial";
  if (looksLikeCannot(leadSentence(text))) return "cannot";
  return "partial";
};

/**
 * 쓰기를 부탁받고 「할 수 없다·지원되지 않는다」로 끝냈는데, 이번 턴에 쓰기 도구가 실려 있고 하나도 부르지 않은 턴(#1194 46R).
 * 양식 목록 화면에서 「새 양식을 만들어 줘. 질문은 2개야」에 create_activity가 실려 있었는데 「보드 화면에서 하세요,
 * 지원되지 않습니다」로 끝냈다. 화면에서 사람이 할 수 있는 일은 카드를 거쳐 Alter도 한다(#1149). 실린 도구가 그 일을
 * 하는지는 모델이 도구 설명으로 판단하게 한 번 되돌린다. 읽기 도구만 부른 턴도 본다(읽은 뒤 못 한다고 끝낼 수 있다).
 * @returns {Array<{ tool: string, why: string }>}
 */
export const unusedWriteTools = ({ text, called, byName, asksWrite }) => {
  if (!asksWrite || answerOutcome(text) !== "cannot") return [];
  const names = typeof byName?.names === "function" ? byName.names() : typeof byName?.keys === "function" ? [...byName.keys()] : [];
  const writes = names.filter((name) => byName.get(name)?.readOnly === false);
  // 저장 없이 결과물을 바로 만드는 도구(정의의 makes 칸, core/makers.js)도 센다. 2026-12-19 테트리스: 문서 도구는 읽기 전용이라
  // 이 되돌림이 보지 않았고, 「게임은 만들 수 없습니다」가 그대로 나갔다.
  const makers = makersOf(names.filter((name) => byName.get(name)).map((name) => ({ ...byName.get(name), name })));
  const usable = [...writes, ...makers.map((one) => one.name)];
  if (!usable.length || usable.some((name) => called?.has?.(name))) return [];
  const out = [];
  if (makers.length) {
    out.push({
      tool: "실린 결과물 도구",
      why: `답이 만들 수 없다고 끝나지만 이번 턴에 결과물을 바로 만드는 도구(${makersLine(makers)})를 부르지 않았습니다. 사용자가 만들어 달라는 것이 이 결과물이면 그 도구로 만들고, 아니면 그 까닭을 그대로 답하세요`,
    });
  }
  if (writes.length) {
    out.push({
      tool: "실린 쓰기 도구",
      why: `답이 할 수 없다고 끝나지만 이번 턴에 쓸 수 있는 쓰기 도구(${writes.slice(0, 8).join(", ")})를 하나도 부르지 않았습니다. 사용자가 부탁한 일이 이 도구의 일이면 지금 화면이 아니어도 불러 확인 카드를 내세요(어디에 만들지 모르면 도구가 고르는 카드를 냅니다). 이 도구들의 일이 아니면 그 까닭과 할 수 있는 곳을 그대로 답하세요`,
    });
  }
  return out;
};
