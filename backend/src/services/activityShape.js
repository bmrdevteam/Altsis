/**
 * 활동 초안의 형태(설문·퀴즈·신청 …). 사용자가 고른 것이 먼저, 없으면 요청 말에서 읽고, 그래도 모르면 초안을 쓰는 모델이 정한다.
 * 화면이 늘 「일반 활동」을 보내 「퀴즈 만들어 줘」도 퀴즈가 꺼진 활동으로 시켰다(2026-12-30). 화면은 고르지 않으면 빈 값을 보낸다.
 */
export const ACTIVITY_FORM_TYPES = {
  survey: "설문·조사",
  quiz: "퀴즈",
  application: "신청·접수",
  checklist: "체크리스트",
  interactive: "인터랙티브(학습 도구)",
  assessment: "평가 활동",
  general: "일반 활동",
};

/** @param {string|null} guessed 요청 말에서 읽은 형태(inferActivityFormType) */
export const activityShape = (picked, guessed) => {
  const known = [picked, guessed]
    .map((one) => String(one || "").trim())
    .find((one) => ACTIVITY_FORM_TYPES[one]);
  const formType = known || "general";
  return {
    formType,
    label: known
      ? ACTIVITY_FORM_TYPES[known]
      : `정해지지 않음. 요청에 맞는 것을 고르세요: ${Object.values(ACTIVITY_FORM_TYPES).join(", ")}. 정답이 정해지는 문제를 푸는 활동이면 quizMode를, 수준을 나눠 채점하는 활동이면 assessmentMode를 true로 둡니다.`,
    /** 만든 초안에 붙일 형태. 모델이 정한 것은 켠 설정에서 읽는다. */
    of: (draft) =>
      known
        ? formType
        : draft?.settings?.quizMode
          ? "quiz"
          : draft?.settings?.assessmentMode
            ? "assessment"
            : "general",
  };
};
