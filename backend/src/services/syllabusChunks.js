/**
 * 강의계획서 초안을 여러 묶음으로 나눠 쓸 때 묶음 사이를 잇는 말과, 선생님이 정해야 해서 비워 둔 칸.
 * 뒤 묶음이 앞 묶음의 글을 보지 못해 7·8주차가 앞 주차 활동을 되풀이하고, 없던 산출물을 「앞 주차에 만든」 것으로 적었다(#3223 110·112묶음).
 * 「모두 채우라」는 지시 때문에 말하지 않은 평가 비율도 지어 넣고는 비웠다고 알렸다.
 */
const SHOWN_CHARS = 400;

const short = (value) => (value.length > SHOWN_CHARS ? `${value.slice(0, SHOWN_CHARS)}…` : value);

/** 이번 묶음 앞뒤의 항목. 묶음이 하나면 빈 글. */
export const neighborBlock = ({ written = [], later = [] } = {}) => {
  const before = written.filter((one) => String(one?.value || "").trim());
  const lines = [];
  if (before.length) {
    lines.push(
      "",
      "## 이 초안에서 먼저 쓴 항목",
      "같은 강의계획서입니다. 주제·활동·산출물을 여기에 맞춰 이어 쓰고, 이미 한 활동을 되풀이하지 마세요. 앞에서 만든 자료를 말할 때는 여기 적힌 것만 말합니다.",
      ...before.map((one) => `- ${JSON.stringify(one.field)}: ${JSON.stringify(short(String(one.value).trim()))}`)
    );
  }
  if (later.length) {
    lines.push("", `이어서 따로 쓸 항목(이번에는 쓰지 말고, 주차가 있으면 여기까지 이어질 만큼 내용을 나눠 두세요): ${later.map((name) => JSON.stringify(name)).join(", ")}`);
  }
  return lines.length ? `${lines.join("\n")}\n` : "";
};

/** 말이 없어 비워 둔 칸을 가르는 지시. 칸 이름은 학교가 정하므로 무엇이 비율 칸인지는 모델이 본다. */
export const UNDECIDED_RULE =
  "선생님이 정할 숫자만 적는 칸(평가 비율·배점)은 요청·자료에 그 숫자가 없으면 지어내거나 0·100으로 채우지 말고, items에서 빼고 undecided에 칸 이름을 적으세요. 화면이 따로 알리니 summary에는 쓰지 마세요. 이 칸만 비울 수 있고 다른 칸은 모두 채웁니다.";

/** 나눠 쓴 계획서의 요약. 첫 묶음은 「1~6주차까지 썼다」고, 마지막 묶음은 「수강대상을 썼다」고 말했다. */
export const wholeSummary = (title, items = []) => `${title ? `「${title}」 ` : ""}강의계획서의 글 칸 ${items.filter((one) => one.value).length}개를 썼습니다.`;

/** 묶음들이 비워 두겠다고 한 칸 가운데 값이 없는 것 */
export const undecidedFields = (chunks = [], items = []) => {
  const empty = new Set(items.filter((one) => !String(one?.value || "").trim()).map((one) => one.field));
  return [...new Set(chunks.flatMap((chunk) => chunk?.undecided || []))].filter((name) => empty.has(name));
};

/** 비워 둔 칸을 알리는 한 줄(없으면 ""). */
export const undecidedNote = (names = []) => (names.length ? `말씀이 없어 비워 둔 칸: ${names.join(", ")}. 정해 주시면 채웁니다.` : "");
