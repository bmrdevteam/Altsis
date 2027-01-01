/** 부탁에 셈하는 법이나 앞뒤 맞추기가 걸린 턴에만 붙는 짧은 안내. No domain imports. */
const CHAR_COUNT = "글자수";
const HOW_MANY = "몇자";
const RUBRIC = "루브릭";
const CRITERIA = "채점기준";

/**
 * 글자 수를 세어 달라는 말(#2980: 목록 번호와 줄바꿈까지 세어 133자를 142자라 함).
 * 고치던 문서가 있으면(docOpen) 문서 고치기 결과가 넣은 글의 수를 알려 주므로 따로 세지 않게 한다.
 */
export const charCountNote = (message, docOpen = false, counted = "") =>
  [CHAR_COUNT, HOW_MANY].some((word) => String(message || "").replace(/\s+/g, "").includes(word))
    ? `글자 수는 읽는 글만 셉니다. 목록 번호·글머리표·꾸밈 부호·줄바꿈은 빼고 셈하는 도구로 세어, 공백을 넣은 수와 뺀 수를 말하세요. 고쳐 쓴 뒤에는 마지막 글로 다시 셉니다.${docOpen ? " 다만 앞 문서에 넣을 글은 미리 세지 말고 edit_document로 바로 넣으세요. 그 결과가 넣은 글의 글자 수를 알려 줍니다." : ""}${counted ? ` ${counted}` : ""}`
    : "";

/** 채점 기준을 쓰거나 고치는 말(#2981: 표는 5점, 아래 유의는 0점). */
const STANDARD = "기준";
/** prior: 고치던 문서의 본문. 채점 기준표를 고치는 「제작 기준만 더 구체적으로」도 채점 기준을 쓰는 말이다(ch-22b). */
export const rubricNote = (message, prior = "") => {
  const flat = String(message || "").replace(/\s+/g, "");
  const onTable = flat.includes(STANDARD) && String(prior || "").replace(/\s+/g, "").includes(CRITERIA);
  return flat.includes(CRITERIA) || flat.includes(RUBRIC) || onTable
    ? "채점 기준은 같은 답안에 점수가 하나만 나오게 씁니다. 단계의 점수는 만점부터 0점까지 비거나 겹치지 않는 구간(예: 12점 만점이면 10~12점, 6~9점, 1~5점, 0점)으로 적습니다. 단계 수를 정해 준 말(「네 단계로」)이면 수준을 그 수만큼 나누고, 내지 않은 0점 칸은 그 수에 넣지 않습니다. 정해진 점수 몇 개만 주는 표면 「표에 적힌 점수만 줍니다」라고 표 위에 밝힙니다. 한 경우는 한 단계에만 들게 합니다. 요소마다 눈으로 세거나 확인할 수 있는 것을 두세 가지 정해 이름 옆에 적고(자료 정리: ① 잰 값마다 단위가 있음 ② 표에 빈칸이 없음 ③ 그래프 두 축에 이름이 있음), 단계는 「셋 다」·「둘」·「하나 이하」처럼 갖춘 수로만 가릅니다. 그러면 비는 경우도 겹치는 경우도 없습니다. 단계마다 다른 잣대(위는 단위와 표, 아래는 글씨)를 쓰거나 「조금 어긋남」, 「적절함」처럼 사람마다 달리 볼 말을 두지 마세요. 「하나만 채우면 한 단계 아래」 같은 규칙을 표 밖에 따로 두지 않습니다. 늦은 제출을 받아 감점하면 0점은 「받는 기간이 끝날 때까지 내지 않은 경우」로만 적습니다. 「기한 안에 내지 않으면 0점」과 함께 쓰면 늦게 낸 학생의 점수가 둘이 됩니다. 단계 이름과 수는 표·안내문·유의 사항에서 똑같이 씁니다."
    : "";
};

const POINTS = "배점";
const FULL = "만점";
/** 「까닭 배점을 6점으로 올려 줘. 만점도 거기 맞춰서」에 만점 10점을 지키려고 식과 계산의 점수를 깎았다(2026-12-29 ch-46a, 열여덟 판 가운데 넷). */
export const pointsNote = (message) =>
  String(message || "").includes(POINTS) && String(message).includes(FULL)
    ? "배점을 바꾸라면 말한 요소의 배점만 바꾸고 나머지 배점은 앞 그대로 둡니다. 만점은 바뀐 배점의 합으로 새로 적고, 제목에 적힌 만점도 함께 고칩니다. 다른 요소의 점수를 줄여 앞 만점을 지키는 것은 사용자가 만점을 그대로 두라고 했을 때만 합니다."
    : "";

const TO_SEND = "께보낼";
const EVERY_PARENT = "학부모";
/** 「가온이 어머니께 보낼 글」의 보내는 이가 학교장으로 나갔다(2026-12-28 teacher 23차 tx-parent-message). */
export const personalLetterNote = (message) =>
  String(message || "").replace(/\s+/g, "").includes(TO_SEND) && !String(message).includes(EVERY_PARENT)
    ? "사용자가 한 사람에게 직접 보내는 글입니다. 받는 이는 사용자가 부른 대로 부르고, 보내는 이는 사용자입니다. 사용자가 말하지 않았으면 학교장 이름으로 끝맺지 말고, 「담임 교사와 상담하세요」처럼 보내는 이를 남처럼 말하지 마세요."
    : "";

const LONGER = "늘려";
const BY_CHARS = "자";
const MANY = /\d{2,}/;
/**
 * 「300자로 늘려 줘」에 사실이 모자란다며 앞 글보다 짧은 두 문장을 내거나, 가정에 보낼 글에 「구체적인 생활 모습: (추후 확인)」을 남겼다
 * (2026-12-29 ch-25c, 여러 판).
 */
export const longerNote = (message) =>
  String(message || "").includes(LONGER) && String(message).includes(BY_CHARS) && MANY.test(String(message))
    ? "글을 늘리는 부탁입니다. 앞 글의 문장은 하나도 빼지 말고 문장을 더해, 앞 글보다 반드시 길게 내세요. 없던 일이나 장면은 짓지 않되, 이미 받은 사실이 읽는 사람에게 뜻하는 것, 격려, 앞으로 바라는 점은 더할 수 있습니다. 그래도 모자라면 거기까지 쓴 글을 내고, 말한 분량에 못 미친다는 것과 어떤 장면을 알려 주면 채울 수 있는지를 답에서 한 번 말하세요. 글 안에는 「(추후 확인)」 같은 표시를 남기지 않습니다."
    : "";

const FEEDBACK = "피드백";
const PASTED = 150; // 이보다 짧으면 붙여 준 학생 글이 없다
/** 거미를 곤충으로 센 것은 교사용 정리에만 적고, 학생에게 줄 글에는 그 자리를 돌아볼 말이 없었다(2026-12-31 비교 측정). */
export const feedbackNote = (message) =>
  String(message || "").includes(FEEDBACK) && String(message).length >= PASTED
    ? "학생 글을 끝까지 살펴 셈, 용어와 분류, 근거보다 넓은 결론을 하나씩 확인한 뒤 피드백을 씁니다. 잘한 점은 글에서 실제로 한 일을 집어 말하고, 틀린 부분을 칭찬하지 않습니다. 고칠 곳의 수를 정해 주지 않았으면 찾은 것을 하나도 빼지 않고, 자리가 모자라면 칭찬을 줄입니다. 답을 알려 주지 말라거나 스스로 찾게 하라는 부탁이면 고칠 곳마다 글의 어느 자리인지와 무엇을 해 보면 알 수 있는지를 질문 하나로 적고, 맞는 값이나 이름은 학생 글에 쓰지 않습니다. 교사용 정리를 함께 부탁했으면 거기 적은 틀린 곳이 모두 학생 글에서도 짚였는지 맞춰 봅니다."
    : "";
