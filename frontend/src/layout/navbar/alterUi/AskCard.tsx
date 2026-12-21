import { useState } from "react";
import style from "../Alter.module.scss";
import { askAnswerText, DECIDE_FOR_ME_LABEL, DECIDE_FOR_ME_TEXT, TAlterAskCard } from "./askCard";
import { AI_TASK_NAME, type TAiTaskKind } from "./aiTask";

type Props = {
  card: TAlterAskCard;
  /** 이미 답했으면(뒤에 사용자 메시지가 있으면) 고를 수 없다. */
  answered: boolean;
  disabled?: boolean;
  onAnswer: (text: string) => void;
  /** 계획 카드의 「AI 작업 요청」(card.aiTask가 있을 때만). 같은 계획으로 내 AI 앱에 보낼 요청을 만든다. */
  onAiTask?: (kind: TAiTaskKind) => void;
};

/**
 * 에이전트가 되묻는 선택지. 질문 문장은 말풍선 본문이 이미 보이므로 여기서는 선택지와
 * 짧은 직접 입력만 둔다. 하나만 고르는 질문은 누르면 바로 보낸다.
 */
const AskCard = ({ card, answered, disabled, onAnswer, onAiTask }: Props) => {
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
    <div className={style.askCard} role="group" aria-label={card.question}>
      {card.facts ? <div className={style.inlineNote}>{card.facts}</div> : null}
      {card.multiple && !answered ? <div className={style.inlineNote}>여러 개 고를 수 있어요</div> : null}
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
              onClick={() => toggle(option.label)}
            >
              <span className={style.askOptionLabel}>{option.label}</span>
              {option.description ? <span className={style.askOptionDesc}>{option.description}</span> : null}
            </button>
          );
        })}
        {card.aiTask && onAiTask && !answered ? (
          <button type="button" className={style.askOption} disabled={locked} onClick={() => !locked && card.aiTask && onAiTask(card.aiTask)}>
            <span className={style.askOptionLabel}>{AI_TASK_NAME}</span>
          </button>
        ) : null}
        {card.decideForMe && !answered ? (
          <button
            type="button"
            className={style.askOption}
            disabled={locked}
            onClick={() => !locked && onAnswer(DECIDE_FOR_ME_TEXT)}
          >
            <span className={style.askOptionLabel}>{DECIDE_FOR_ME_LABEL}</span>
          </button>
        ) : null}
      </div>
      {!answered && (card.allowText || card.multiple) ? (
        <div className={style.askTextRow}>
          {card.allowText ? (
            <input
              className={style.askText}
              value={text}
              disabled={locked}
              placeholder="직접 입력"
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
            보내기
          </button>
        </div>
      ) : null}
    </div>
  );
};

export default AskCard;
