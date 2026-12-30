/**
 * 활동 초안의 형태(설문·퀴즈·신청 …). 사용자가 고른 것이 먼저, 없으면 요청 말에서 읽고, 그래도 모르면 초안을 쓰는 모델이 정한다.
 * 화면이 늘 「일반 활동」을 보내 「퀴즈 만들어 줘」도 퀴즈가 꺼진 활동으로 시켰다(2026-12-30). 화면은 고르지 않으면 빈 값을 보낸다.
 *
 * 카드에서 고르는 형태는 core/draftShapes.js에 있다. 형태는 방향만 정한다: 견본(core/activityExemplars.js)과 아래의 「보통 이렇게」를 함께 보이고,
 * 문항과 설정은 요청을 읽고 정한다. 「꼭 넣을 것」만 사용자가 못 박는다.
 */
import { DRAFT_SHAPES } from "./aiAlterPublic.js";

/** 체크리스트와 인터랙티브는 카드에 없다. 요청에 그 말이 있을 때 읽는다. */
export const ACTIVITY_FORM_TYPES = Object.freeze({
  ...Object.fromEntries(DRAFT_SHAPES.activity.map(({ id, name }) => [id, name])),
  checklist: "체크리스트",
  interactive: "인터랙티브(학습 도구)",
});
const UNNAMED = "활동";

/** 수업에서 하는 활동. 안내에 학습 목표·준비물·순서를 둘 수 있다. */
export const LEARNING_ACTIVITY_TYPES = new Set(["general", "assessment", "interactive", "aiTalk", "fieldwork", "sharing", "peerReview", "log"]);

/** 형태마다 보통 쓰는 요소와 설정. 요청이 다르게 말하면 요청이 먼저다. */
const USUAL = Object.freeze({
  aiTalk: "aiChat 문항 하나를 두고 그 content에 챗봇의 역할을 적습니다: 답을 대신 써 주지 않고 되물어 생각을 돕기, 학생 수준에 맞는 말, 모르는 것은 모른다고 하기. 그다음에 대화로 달라진 생각을 자기 말로 쓰는 응답 문항을 둡니다. 챗봇이 한 말이 맞는지 확인하게 하는 문항이 하나는 있어야 합니다.",
  fieldwork: "그 자리에서 휴대폰으로 답합니다. 본 곳(location), 찍은 사진(file), 본 것 그대로와 거기서 든 생각을 나누어 쓰는 문항을 둡니다. 여러 곳을 가면 allowMultipleResponses를 true로 하고 한 곳에 한 번씩 내게 합니다. 안전 약속을 안내에 적습니다.",
  sharing: "낸 것을 서로 읽습니다. shareResponses를 true로 하고, 모두가 본다는 것을 안내 첫머리에 밝힙니다. 남에게 보이기 어려운 것은 묻지 않습니다. 읽고 나서 할 일(고른 글에 한마디 남기기 등)을 적습니다.",
  peerReview: "한 사람이 여러 명에게 쓰므로 allowMultipleResponses를 true로 하고, 첫 문항을 userSelect(누구에게 쓰는지)로 둡니다. 볼 점마다 scale이나 radio를 쓰고, 근거가 되는 장면을 쓰는 문항과 다음에 해 볼 것을 권하는 문항을 둡니다. shareResponses는 false로 두고, 누가 볼 수 있는지 안내에 적습니다.",
  log: "짧게, 자주 씁니다. 한 번에 2~3분이면 끝나게 문항을 넷 안팎으로 둡니다. 기간과 요일을 받았으면 openAt·closeAt과 weekdaySchedule을 쓰고, 받지 않았으면 allowMultipleResponses만 true로 두고 요일을 지어내지 않습니다.",
  consent: "무엇에 동의하는지 표로 먼저 보이고(하는 일, 때, 곳, 비용, 다루는 개인정보), 동의하지 않아도 되는지와 그때 어떻게 되는지를 밝힙니다. 동의와 동의하지 않음을 나란히 고르게 하고, 마지막에 signature를 둡니다. 동의하지 않는 사람에게 까닭을 꼭 쓰게 하지 않습니다.",
});

/** 설정 카드의 「꼭 넣을 것」 → 지시문의 말 */
const MUST = Object.freeze({
  file: "file 문항(사진이나 파일 내기)",
  link: "link 문항(주소 내기)",
  drawing: "drawing 문항(손으로 그려 내기)",
  location: "location 문항(지도에서 곳 고르기)",
  signature: "signature 문항(손글씨 서명)",
  aiChat: "aiChat 문항(학습 챗봇)과 그 지침",
  userSelect: "userSelect 문항(사람 고르기)",
  weekday: "요일마다 내기(weekdaySchedule). 기간이나 요일을 받지 않았으면 오늘부터 4주, 평일로 두고 description에 교사가 고칠 수 있다고 적습니다",
  share: "결과 공유(shareResponses true). 모두가 본다는 것을 안내에 밝힙니다",
  seats: "선착순이나 자리 예약(seats). 받을 수를 받지 않았으면 1로 두고 안내에 「(선생님이 채움)」이라 적습니다",
  showWhen: "앞의 답에 따라 보이는 문항(showWhen)",
});
export const ACTIVITY_MUST_IDS = Object.freeze(Object.keys(MUST));

const mustText = (ids) => {
  const wanted = (Array.isArray(ids) ? ids : []).filter((id) => Object.hasOwn(MUST, id));
  return wanted.length ? `\n- 교사가 꼭 넣으라고 고른 것입니다. 하나도 빠뜨리지 마세요:\n${wanted.map((id) => `  · ${MUST[id]}`).join("\n")}` : "";
};

/** 지시문의 「활동 형태」에 덧붙일 말. 덧붙일 것이 없으면 "". */
export const activityShapeGuide = (formType, must) =>
  `${USUAL[formType] ? `\n- 이 형태는 보통 이렇게 합니다. 요청이 다르게 말하면 요청을 따르세요: ${USUAL[formType]}` : ""}${mustText(must)}`;

/** 요청에 이 말이 있으면 그 형태다. 「현장 조사」를 설문으로, 「동료 평가」를 채점 활동으로 읽지 않게 inferActivityFormType보다 먼저 본다. */
const SAID = Object.freeze({
  동료평가: "peerReview",
  상호평가: "peerReview",
  현장조사: "fieldwork",
  답사: "fieldwork",
  동의서: "consent",
  회신서: "consent",
  관찰일지: "log",
  독서일지: "log",
  챗봇과: "aiTalk",
  AI와대화: "aiTalk",
});
export const saidActivityShape = (request) => {
  const said = String(request || "").replace(/\s+/g, "");
  return SAID[Object.keys(SAID).find((word) => said.includes(word))] || null;
};

/** @param {string|null} guessed 요청 말에서 읽은 형태(inferActivityFormType) */
export const activityShape = (picked, guessed) => {
  const known = [picked, guessed]
    .map((one) => String(one || "").trim())
    .find((one) => Object.hasOwn(ACTIVITY_FORM_TYPES, one));
  const formType = known || "general";
  /** 만든 초안에 붙일 형태. 모델이 정한 것은 켠 설정에서 읽는다. */
  const of = (draft) => {
    if (known) return formType;
    if (draft?.settings?.quizMode) return "quiz";
    return draft?.settings?.assessmentMode ? "assessment" : "general";
  };
  return {
    formType,
    label: known
      ? ACTIVITY_FORM_TYPES[known]
      : `정해지지 않음. 요청에 맞는 것을 고르세요: ${Object.values(ACTIVITY_FORM_TYPES).join(", ")}. 정답이 정해지는 문제를 푸는 활동이면 quizMode를, 수준을 나눠 채점하는 활동이면 assessmentMode를 true로 둡니다.`,
    of,
    /** 답에 적을 이름. 무엇인지 정하지 않은 활동을 「수업 활동」이라 부르지 않는다. */
    nameOf: (draft) => (known || of(draft) !== "general" ? ACTIVITY_FORM_TYPES[of(draft)] : UNNAMED),
  };
};
