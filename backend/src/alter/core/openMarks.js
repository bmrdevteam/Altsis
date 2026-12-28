/**
 * 앞 문서에 「확인 필요」로 남겨 둔 줄. 서로 어긋나는 두 줄에 저마다 표시를 달아 두면, 사용자가 답을 정해 줘도 맞지 않게 된 줄이
 * 남았다(2026-12-28 시험판 ch-11c: 「15점이면 심의하는 거래」 뒤에도 「10점이면 퇴사합니다. [확인 필요]」).
 */
const MARK = "확인 필요";
const LINES_MAX = 6;
const LINE_CHARS = 160;

export const openMarksNote = (content) => {
  const open = String(content || "").split("\n").filter((line) => line.includes(MARK)).slice(0, LINES_MAX).map((line) => line.trim().slice(0, LINE_CHARS));
  if (!open.length) return "";
  return `앞 문서에 「확인 필요」로 남은 줄:\n${open.join("\n")}\n이번 말로 답이 정해진 것은 표시를 지우세요. 서로 어긋나던 두 줄 가운데 하나가 맞다고 정해지면 맞지 않게 된 다른 줄은 문서에서 통째로 지우고, 답에 무엇을 지웠는지 적으세요. 이번 말이 다루지 않은 것만 표시와 함께 그대로 둡니다.`;
};
