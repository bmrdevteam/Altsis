import i18n from "i18n";
import { useState } from "react";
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
 * 에이전트가 되묻는 카드: 질문이 이름이고 보기는 칩이다(설명이 붙은 보기는 줄). 하나만 고르는 질문은 누르면 바로 보낸다.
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
  const detailed = others.some((option) => option?.description);
  return (
    <ToneCard
      {...look}
      title={card.plan?.task || ask}
      sub={card.plan ? [card.plan.place, card.plan.sources].filter(Boolean).join(" · ") : card.multiple ? i18n.t("alter:ask.multiple") : undefined}
      ariaLabel={question}
      actions={
        go ? (
          <button type="button" className={tone.primary} disabled={locked} onClick={() => press(go)}>
            {askOptionName(card, go)}
          </button>
        ) : null
      }
    >
      {!card.plan && steps.length ? <p className={`${tone.note} ${own.steps}`}>{steps.join("\n")}</p> : null}
      {card.facts ? <p className={tone.note}>{askFactsText(card)}</p> : null}
      <div className={detailed ? tone.rows : `${tone.chips} ${own.options}`}>
        {others.map((option) =>
          option ? (
            <button key={option.label} type="button" className={detailed ? `${tone.row} ${own.option}` : tone.chip} aria-pressed={selected.includes(option.label)} disabled={locked} onClick={() => press(option)}>
              <span className={detailed ? own.name : undefined}>{askOptionName(card, option)}</span>
              {option.description ? <span className={own.desc}>{askOptionDesc(option)}</span> : null}
            </button>
          ) : null
        )}
        {card.decideForMe ? (
          <button type="button" className={detailed ? `${tone.row} ${own.option}` : `${tone.chip} ${tone.chipAction}`} disabled={locked} onClick={() => onAnswer(DECIDE_FOR_ME_TEXT)}>
            {decideForMeName()}
          </button>
        ) : null}
        {card.aiTask && onAiTask ? (
          <button type="button" className={`${tone.chip} ${tone.chipAction}`} disabled={locked} onClick={() => card.aiTask && onAiTask(card.aiTask)}>
            {aiTaskName()}
          </button>
        ) : null}
        {card.plan && onChangePlace ? (
          <button type="button" className={`${tone.chip} ${tone.chipAction}`} disabled={locked} onClick={onChangePlace}>
            {i18n.t("alter:ask.changePlace")}
          </button>
        ) : null}
      </div>
      {card.allowText || card.multiple ? (
        <div className={own.typeRow}>
          {card.allowText ? (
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
          ) : null}
          <button type="button" className={tone.primary} disabled={locked || !answer} onClick={submit}>
            {i18n.t("alter:ui.send")}
          </button>
        </div>
      ) : null}
    </ToneCard>
  );
};

export default AskCard;
