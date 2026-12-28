import i18n from "i18n";
import { useState } from "react";
import AnswerIcon from "./answerIcons";
import ToneCard, { ToneEnd } from "./ToneCard";
import tone from "./ToneCard.module.scss";
import own from "./AskCard.module.scss";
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
 * 에이전트가 되묻는 카드: 질문이 이름이고 보기는 번호가 붙은 줄이다. 하나만 고르는 질문은 누르면 바로 보낸다.
 * 맨 아래 줄에 직접 쓸 수 있고, 「건너뛰기」와 여럿을 고른 뒤의 「보내기」는 다른 카드처럼 머리 오른쪽에 있다.
 * 답한 뒤에는 질문 한 줄로 접힌다. 무엇을 골랐는지는 바로 아래 내 말에 있다.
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
  const press = (option: TAlterAskCard["options"][number]) => {
    if (locked) return;
    if (option.skill && onSkill) onSkill(option.skill);
    else toggle(option.label);
  };

  const question = askQuestionText(card);
  // 질문의 첫 줄이 이름이고, 이어지는 줄(계획의 단계)은 카드 안에 적는다.
  const [ask, ...steps] = question.split("\n");
  const look = { tone: "agent", icon: "question" } as const;
  if (answered) return <ToneEnd {...look} text={card.plan?.task || ask} />;

  // 계획 카드의 첫 보기는 「진행」이다. 다른 카드처럼 머리 오른쪽에 둔다.
  const planned = !!card.plan || !!card.id?.startsWith("plan-");
  const [go, ...others] = planned ? card.options : [undefined, ...card.options];
  const ready = !!answer && !locked;
  const extras = [
    { label: aiTaskName(), run: card.aiTask && onAiTask ? () => card.aiTask && onAiTask(card.aiTask) : undefined },
    { label: i18n.t("alter:ask.changePlace"), run: card.plan ? onChangePlace : undefined },
  ].filter((one) => one.run);
  return (
    <ToneCard
      {...look}
      title={card.plan?.task || ask}
      sub={card.plan ? [card.plan.place, card.plan.sources].filter(Boolean).join(" · ") : card.multiple ? i18n.t("alter:ask.multiple") : undefined}
      ariaLabel={question}
      actions={
        <>
          {card.decideForMe && !ready ? (
            <button type="button" className={tone.soft} disabled={locked} title={decideForMeName()} onClick={() => onAnswer(DECIDE_FOR_ME_TEXT)}>
              {i18n.t("alter:ask.skip")}
            </button>
          ) : null}
          {ready || card.multiple ? (
            <button type="button" className={tone.primary} disabled={!ready} onClick={submit}>
              {i18n.t("alter:ui.send")}
            </button>
          ) : null}
          {go ? (
            <button type="button" className={tone.primary} disabled={locked} onClick={() => press(go)}>
              {askOptionName(card, go)}
            </button>
          ) : null}
        </>
      }
    >
      {!card.plan && steps.length ? <p className={`${tone.note} ${own.steps}`}>{steps.join("\n")}</p> : null}
      {card.facts ? <p className={tone.note}>{askFactsText(card)}</p> : null}
      <div className={tone.rows}>
        {others.map((option, at) =>
          option ? (
            <button key={option.label} type="button" className={tone.row} aria-pressed={selected.includes(option.label)} disabled={locked} onClick={() => press(option)}>
              <span className={own.number} aria-hidden>
                {selected.includes(option.label) ? <AnswerIcon name="check" size={16} /> : at + 1}
              </span>
              <span className={own.option}>
                <span>{askOptionName(card, option)}</span>
                {option.description ? <span className={own.desc}>{askOptionDesc(option)}</span> : null}
              </span>
            </button>
          ) : null
        )}
        {card.allowText ? (
          <label className={tone.row}>
            <span className={own.number} aria-hidden>
              <AnswerIcon name="edit" size={14} />
            </span>
            <input
              className={own.input}
              value={text}
              disabled={locked}
              aria-label={i18n.t("alter:ask.typeOwn")}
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
          </label>
        ) : null}
        {extras.length ? (
          <div className={`${tone.row} ${own.extras}`}>
            {extras.map(({ label, run }) => (
              <button key={label} type="button" className={tone.link} disabled={locked} onClick={run}>
                {label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </ToneCard>
  );
};

export default AskCard;
