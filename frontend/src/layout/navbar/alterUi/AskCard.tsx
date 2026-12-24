import i18n from "i18n";
import { useState } from "react";
import style from "../Alter.module.scss";
import line from "./SetupLine.module.scss";
import { askAnswerText, askFactsText, askOptionDesc, askOptionName, askQuestionText, DECIDE_FOR_ME_TEXT, decideForMeName, TAlterAskCard } from "./askCard";
import { aiTaskName, type TAiTaskKind } from "./aiTask";

type Props = {
  card: TAlterAskCard;
  /** 이미 답했으면(뒤에 사용자 메시지가 있으면) 고를 수 없다. */
  answered: boolean;
  disabled?: boolean;
  onAnswer: (text: string) => void;
  /** 계획 카드의 「AI 작업 요청」(card.aiTask가 있을 때만). 같은 계획으로 내 AI 앱에 보낼 요청을 만든다. */
  onAiTask?: (kind: TAiTaskKind) => void;
  /** 챗봇 넘김 카드의 스킬 칩 보기(option.skill): 그 칩을 켜고 앞 질문으로 계획 카드를 띄운다(시안 「챗봇」). */
  onSkill?: (skill: string) => void;
  /** 계획 카드의 「자리 바꾸기」: 처음 요청에 자리를 덧붙여 다시 보낼 수 있게 입력란을 채운다. */
  onChangePlace?: () => void;
};

/**
 * 에이전트가 되묻는 선택지. 질문 문장은 말풍선 본문이 이미 보이므로 여기서는 선택지와
 * 짧은 직접 입력만 둔다. 하나만 고르는 질문은 누르면 바로 보낸다.
 */
const AskCard = ({ card, answered, disabled, onAnswer, onAiTask, onSkill, onChangePlace }: Props) => {
  const [selected, setSelected] = useState<string[]>([]);
  const [text, setText] = useState("");
  const locked = answered || !!disabled;

  const toggle = (label: string) => {
    if (locked) return;
    if (!card.multiple) {
      if (!text.trim()) {
        onAnswer(label);
        return;
      }
      setSelected([label]);
      return;
    }
    setSelected((prev) => (prev.includes(label) ? prev.filter((l) => l !== label) : [...prev, label]));
  };

  const answer = askAnswerText(selected, text);
  const submit = () => {
    if (locked || !answer) return;
    onAnswer(answer);
  };

  return (
    <div className={style.askCard} role="group" aria-label={askQuestionText(card)}>
      {card.plan ? (
        <dl className={line.planLines}>
          <dt>{i18n.t("alter:plan.task")}</dt>
          <dd>{card.plan.task}</dd>
          {card.plan.place ? (<><dt>{i18n.t("alter:plan.place")}</dt><dd>{card.plan.place}</dd></>) : null}
          {card.plan.sources ? (<><dt>{i18n.t("alter:plan.sources")}</dt><dd>{card.plan.sources}</dd></>) : null}
        </dl>
      ) : null}
      {card.facts ? <div className={style.inlineNote}>{askFactsText(card)}</div> : null}
      {card.multiple && !answered ? <div className={style.inlineNote}>{i18n.t("alter:ask.multiple")}</div> : null}
      <div className={style.askOptions}>
        {card.options.map((option) => {
          const on = selected.includes(option.label);
          return (
            <button
              key={option.label}
              type="button"
              className={on ? `${style.askOption} ${style.askOptionOn}` : style.askOption}
              aria-pressed={on}
              disabled={locked}
              onClick={() => (option.skill && onSkill ? !locked && onSkill(option.skill) : toggle(option.label))}
            >
              <span className={style.askOptionLabel}>{askOptionName(card, option)}</span>
              {option.description ? <span className={style.askOptionDesc}>{askOptionDesc(option)}</span> : null}
            </button>
          );
        })}
        {card.aiTask && onAiTask && !answered ? (
          <button type="button" className={style.askOption} disabled={locked} onClick={() => !locked && card.aiTask && onAiTask(card.aiTask)}>
            <span className={style.askOptionLabel}>{aiTaskName()}</span>
          </button>
        ) : null}
        {card.decideForMe && !answered ? (
          <button
            type="button"
            className={style.askOption}
            disabled={locked}
            onClick={() => !locked && onAnswer(DECIDE_FOR_ME_TEXT)}
          >
            <span className={style.askOptionLabel}>{decideForMeName()}</span>
          </button>
        ) : null}
      </div>
      {card.plan && onChangePlace && !answered ? (
        <button type="button" className={line.planMissing} disabled={locked} onClick={() => !locked && onChangePlace()}>
          {i18n.t("alter:ask.changePlace")}
        </button>
      ) : null}
      {!answered && (card.allowText || card.multiple) ? (
        <div className={style.askTextRow}>
          {card.allowText ? (
            <input
              className={style.askText}
              value={text}
              disabled={locked}
              placeholder={i18n.t("alter:ask.typeOwn")}
              maxLength={300}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  submit();
                }
              }}
            />
          ) : null}
          <button type="button" className={style.inlinePrimary} disabled={locked || !answer} onClick={submit}>
            {i18n.t("alter:ui.send")}
          </button>
        </div>
      ) : null}
    </div>
  );
};

export default AskCard;
