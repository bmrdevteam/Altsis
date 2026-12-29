/** 퀴즈 모드의 설정 칸(AltForm.settings.quizSettings) */
export const quizSettingsFields = {
  scoreReveal: {
    type: String,
    enum: ["immediately", "afterGrading", "afterDeadline", "never"],
    default: "immediately",
  },
  answerReveal: {
    type: String,
    enum: ["immediately", "afterDeadline", "never"],
    default: "afterDeadline",
  },
  showWrongMarks: { type: Boolean, default: true },
  /** 시험: 시작을 눌러야 문항이 열리고, 한 번만 낸다(services/quizExamRules.js) */
  exam: {
    type: {
      enabled: { type: Boolean, default: false },
      /** 시간 제한(분). 0이면 제한 없음 */
      minutes: { type: Number, min: 0, default: 0 },
      shuffleQuestions: { type: Boolean, default: false },
      shuffleOptions: { type: Boolean, default: false },
      oneByOne: { type: Boolean, default: true },
      logLeave: { type: Boolean, default: true },
      blockCopy: { type: Boolean, default: true },
      alterOff: { type: Boolean, default: true },
    },
    default: undefined,
  },
};
