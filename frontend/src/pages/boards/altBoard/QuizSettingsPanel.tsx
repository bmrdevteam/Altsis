import i18n from "i18n";
import { ReactNode } from "react";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import { TQuizSettings } from "types/altForm";
import { TQuizExamSettings } from "types/quizExam";
import SettingsHint from "./SettingsHint";
import { defaultExamSettings, EXAM_MAX_MINUTES } from "./exam/examRules";
import boardStyle from "./altBoard.module.scss";
import style from "./quizGrading.module.scss";

type Props = { value: TQuizSettings; onChange: (next: TQuizSettings) => void };
type Switches = "oneByOne" | "logLeave" | "blockCopy" | "alterOff";

const SCORE_REVEALS: TQuizSettings["scoreReveal"][] = ["immediately", "afterGrading", "afterDeadline", "never"];
const ANSWER_REVEALS: TQuizSettings["answerReveal"][] = ["immediately", "afterDeadline", "never"];
const SWITCHES: Switches[] = ["oneByOne", "logLeave", "blockCopy", "alterOff"];

const Row = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <div className={boardStyle.settingsNestedRow}>
    <div className={boardStyle.settingsLabelRow}>
      <span className={boardStyle.settingsNestedLabel}>{label}</span>
      {hint && <SettingsHint text={hint} />}
    </div>
    <div className={boardStyle.settingsNestedControl}>{children}</div>
  </div>
);

/** 양식 설정의 「퀴즈 모드」 아래: 점수·정답 공개와 시험 */
const QuizSettingsPanel = ({ value, onChange }: Props) => {
  const exam = { ...defaultExamSettings(), ...value.exam };
  const setExam = (patch: Partial<TQuizExamSettings>) => onChange({ ...value, exam: { ...exam, ...patch } });
  const reveal = (name: "scoreReveal" | "answerReveal", choices: string[]) => (
    <Row label={i18n.t(`forms:builder.settings.${name}`)} hint={i18n.t(`forms:builder.settings.${name}Hint`)}>
      <select aria-label={i18n.t(`forms:builder.settings.${name}`)} className={boardStyle.settingsNestedSelect} value={value[name]} onChange={(e) => onChange({ ...value, [name]: e.target.value } as TQuizSettings)}>
        {choices.map((choice) => (
          <option key={choice} value={choice}>
            {i18n.t(`forms:builder.settings.${choice}` as "forms:builder.settings.immediately")}
          </option>
        ))}
      </select>
    </Row>
  );
  const check = (name: "shuffleQuestions" | "shuffleOptions") => (
    <label>
      <input type="checkbox" checked={exam[name]} onChange={(e) => setExam({ [name]: e.target.checked })} />
      {i18n.t(`forms:exam.settings.${name}`)}
    </label>
  );
  return (
    <div className={boardStyle.settingsNested}>
      <Row label={i18n.t("forms:exam.settings.exam")} hint={i18n.t("forms:exam.settings.examHint")}>
        <ToggleSwitch checked={exam.enabled} onChange={(enabled) => setExam({ enabled })} ariaLabel={i18n.t("forms:exam.settings.exam")} />
      </Row>
      {exam.enabled && (
        <>
          <Row label={i18n.t("forms:exam.settings.minutes")} hint={i18n.t("forms:exam.settings.minutesHint")}>
            <label className={style.minutes}>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={EXAM_MAX_MINUTES}
                value={exam.minutes || ""}
                placeholder="-"
                aria-label={i18n.t("forms:exam.settings.minutes")}
                onChange={(e) => setExam({ minutes: Math.min(EXAM_MAX_MINUTES, Math.max(0, Math.floor(Number(e.target.value)) || 0)) })}
              />
              {i18n.t("forms:exam.settings.minuteUnit")}
            </label>
          </Row>
          <Row label={i18n.t("forms:exam.settings.shuffle")}>
            <div className={style.checks}>
              {check("shuffleQuestions")}
              {check("shuffleOptions")}
            </div>
          </Row>
          {SWITCHES.map((name) => (
            <Row key={name} label={i18n.t(`forms:exam.settings.${name}`)} hint={name === "logLeave" ? i18n.t("forms:exam.settings.logLeaveHint") : undefined}>
              <ToggleSwitch checked={exam[name]} onChange={(on) => setExam({ [name]: on })} ariaLabel={i18n.t(`forms:exam.settings.${name}`)} />
            </Row>
          ))}
        </>
      )}
      {reveal("scoreReveal", SCORE_REVEALS)}
      {reveal("answerReveal", ANSWER_REVEALS)}
    </div>
  );
};

export default QuizSettingsPanel;
