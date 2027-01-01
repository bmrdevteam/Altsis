import i18n from "i18n";
import { KeyboardEvent, useState } from "react";
import Svg from "assets/svg/Svg";
import { TAltFormField } from "types/altForm";
import { QUIZ_GRADABLE_TYPES, QUIZ_TEXT_TYPES, QUIZ_WORK_TYPES, quizShownPoints, toggleCorrectOption, withAcceptedAnswer, withDefaultPoints } from "./quizAnswerKey";
import boardStyle from "./altBoard.module.scss";
import style from "./quizGrading.module.scss";

type Props = { field: TAltFormField; onChange: (patch: Partial<TAltFormField>) => void };

/** 주관식의 정답: 맞는 답을 여러 개 적거나(띄어쓰기·대소문자는 따지지 않는다) 교사가 직접 채점한다. */
const TextAnswer = ({ field, onChange }: Props) => {
  const [typed, setTyped] = useState("");
  const byKey = Array.isArray(field.correctAnswer);
  const answers: string[] = byKey ? field.correctAnswer : [];
  const add = () => {
    onChange({ correctAnswer: withAcceptedAnswer(answers, typed) });
    setTyped("");
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return; // 한글을 짓는 중의 Enter는 글자를 맺는 것이다
    e.preventDefault();
    add();
  };
  return (
    <>
      <div className={style.modes}>
        <button type="button" aria-pressed={byKey} onClick={() => !byKey && onChange({ correctAnswer: [] })}>
          {i18n.t("forms:builder.quiz.byKey")}
        </button>
        <button type="button" aria-pressed={!byKey} onClick={() => onChange({ correctAnswer: undefined })}>
          {i18n.t("forms:builder.quiz.byHand")}
        </button>
      </div>
      {byKey && (
        <div className={boardStyle.fieldSubPanelRow}>
          <span className={boardStyle.fieldSubPanelRowLabel}>{i18n.t("forms:builder.quiz.answer")}</span>
          <div className={style.answers}>
            {answers.map((answer) => (
              <span key={answer} className={style.answer}>
                {answer}
                <button type="button" aria-label={i18n.t("forms:builder.quiz.removeAnswer", { answer })} onClick={() => onChange({ correctAnswer: answers.filter((one) => one !== answer) })}>
                  <Svg type="x" width="14px" height="14px" />
                </button>
              </span>
            ))}
            <input
              value={typed}
              placeholder={i18n.t(answers.length ? "forms:builder.quiz.anotherAnswer" : "forms:builder.quiz.answer")}
              aria-label={i18n.t("forms:builder.quiz.answer")}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={onKeyDown}
              onBlur={() => typed.trim() && add()}
            />
          </div>
        </div>
      )}
    </>
  );
};

const ChoiceAnswer = ({ field, onChange }: Props) => {
  const pick = <option value="">{i18n.t("forms:builder.cond.pick")}</option>;
  if (field.type === "select" || field.type === "radio")
    return (
      <select aria-label={i18n.t("forms:builder.quiz.answer")} className={boardStyle.fieldSubPanelSelect} value={field.correctAnswer ?? ""} onChange={(e) => onChange({ correctAnswer: e.target.value || undefined })}>
        {pick}
        {field.options?.map((opt, i) => (
          <option key={i} value={opt}>
            {opt}
          </option>
        ))}
      </select>
    );
  if (field.type === "number")
    return (
      <input
        aria-label={i18n.t("forms:builder.quiz.answer")}
        className={boardStyle.fieldSubPanelInput}
        type="number"
        value={field.correctAnswer ?? ""}
        onChange={(e) => onChange({ correctAnswer: e.target.value ? Number(e.target.value) : undefined })}
      />
    );
  if (field.type === "checkbox")
    return (
      <select
        aria-label={i18n.t("forms:builder.quiz.answer")}
        className={boardStyle.fieldSubPanelSelect}
        value={field.correctAnswer === true ? "true" : field.correctAnswer === false ? "false" : ""}
        onChange={(e) => onChange({ correctAnswer: e.target.value ? e.target.value === "true" : undefined })}
      >
        {pick}
        <option value="true">{i18n.t("forms:builder.quiz.checked")}</option>
        <option value="false">{i18n.t("forms:builder.quiz.unchecked")}</option>
      </select>
    );
  return (
    <span className={boardStyle.fieldSubPanelHint}>
      {(field.options || []).map((opt) => (
        <label key={opt}>
          <input
            type="checkbox"
            checked={Array.isArray(field.correctAnswer) && field.correctAnswer.includes(opt)}
            onChange={() => onChange({ correctAnswer: toggleCorrectOption(field.correctAnswer, opt) })}
          />
          {opt}
        </label>
      ))}
    </span>
  );
};

/** 접힌 문항 줄의 배점 */
export const QuizPointsBadge = ({ field }: { field: TAltFormField }) => {
  const points = quizShownPoints(field);
  if (!points) return null;
  return <span className={boardStyle.fieldCollapsedType}>{i18n.t(points === 1 ? "forms:builder.quiz.shownPointsOne" : "forms:builder.quiz.shownPointsMany", { points })}</span>;
};

/** 양식 편집: 퀴즈 문항의 배점과 정답 */
const QuizFieldSettings = ({ field, onChange }: Props) => {
  const onAnswer = (patch: Partial<TAltFormField>) => onChange(withDefaultPoints(field, patch));
  const isText = QUIZ_TEXT_TYPES.includes(field.type);
  const isWork = QUIZ_WORK_TYPES.includes(field.type);
  const isChoice = QUIZ_GRADABLE_TYPES.includes(field.type);
  const gradable = isText || isWork || isChoice;
  return (
    <div className={boardStyle.fieldSubPanel}>
      <div className={boardStyle.fieldSubPanelTitle}>{i18n.t("forms:builder.quiz.title")}</div>
      {gradable && (
        <div className={boardStyle.fieldSubPanelRow}>
          <span className={boardStyle.fieldSubPanelRowLabel}>{i18n.t("forms:builder.quiz.points")}</span>
          <div className={boardStyle.fieldSubPanelInline}>
            <input
              aria-label={i18n.t("forms:builder.quiz.points")}
              className={boardStyle.fieldSubPanelInput}
              type="number"
              min={0}
              value={field.points ?? ""}
              onChange={(e) => onChange({ points: e.target.value ? Math.max(0, Number(e.target.value)) : undefined })}
            />
            <span className={boardStyle.fieldSubPanelHint}>{i18n.t("forms:builder.quiz.pointsUnit")}</span>
          </div>
        </div>
      )}
      {isText && <TextAnswer field={field} onChange={onAnswer} />}
      {isChoice && (
        <div className={boardStyle.fieldSubPanelRow}>
          <span className={boardStyle.fieldSubPanelRowLabel}>{i18n.t("forms:builder.quiz.answer")}</span>
          <ChoiceAnswer field={field} onChange={onAnswer} />
        </div>
      )}
      {isWork && <div className={boardStyle.fieldSubPanelHint}>{i18n.t("forms:builder.quiz.byHand")}</div>}
      {!gradable && <div className={boardStyle.fieldSubPanelHint}>{i18n.t("forms:builder.quiz.notGraded")}</div>}
    </div>
  );
};

export default QuizFieldSettings;
