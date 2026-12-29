import i18n from "i18n";
import { useEffect, useState } from "react";
import AnswerIcon from "./answerIcons";
import ToneCard, { ToneEnd } from "./ToneCard";
import tone from "./ToneCard.module.scss";
import own from "./AskCard.module.scss";
import { askAnswerText, askFactsText, askOptionDesc, askOptionName, askParts, askQuestionText, DECIDE_FOR_ME_TEXT, TAlterAskCard } from "./askCard";
import { aiTaskName, type TAiTaskKind } from "./aiTask";

type Props = {
  card: TAlterAskCard;
  /** 이미 답했으면(뒤에 사용자 메시지가 있으면) 고를 수 없다. */
  answered: boolean;
  disabled?: boolean;
  /** 입력란에 쓰고 아직 보내지 않은 말. 카드의 단추를 누르면 고른 보기와 함께 간다. */
  typed?: string;
  /** 고르거나 카드에 쓴 답(아직 보내지 않음). 입력란에서 보내면 함께 간다. */
  onPick?: (answer: string) => void;
  onAnswer: (text: string) => void;
  /** 계획 카드의 「AI 작업 요청」(card.aiTask가 있을 때만). 같은 계획으로 내 AI 앱에 보낼 요청을 만든다. */
  onAiTask?: (kind: TAiTaskKind) => void;
  /** 챗봇 넘김 카드의 스킬 칩 보기(option.skill): 그 칩을 켜고 앞 질문으로 계획 카드를 띄운다(시안 「챗봇」). */
  onSkill?: (skill: string) => void;
  /** 계획 카드의 「자리 바꾸기」: 처음 요청에 자리를 덧붙여 다시 보낼 수 있게 입력란을 채운다. */
  onChangePlace?: () => void;
};

/** 질문의 내용: 「- 」로 시작하는 줄은 목록으로, 나머지는 보통 글로 */
const AskBody = ({ lines }: { lines: string[] }) => (
  <div className={own.body}>
    {lines.map((line, at) =>
      line.startsWith("- ") ? (
        <span key={at} className={own.bullet}>
          {line.slice(2)}
        </span>
      ) : (
        <span key={at}>{line}</span>
      )
    )}
  </div>
);

/**
 * 에이전트가 되묻는 카드: 짧은 질문이 이름이고 이어지는 내용은 본문 글이다. 보기는 번호가 붙은 줄이다. 하나만 고르는 질문은 누르면 바로 보낸다.
 * 맨 아래 줄에 직접 쓸 수 있고, 「알아서 정하기」와 여럿을 고른 뒤의 「보내기」는 다른 카드처럼 머리 오른쪽에 있다.
 * 답한 뒤에는 질문 한 줄로 접힌다. 무엇을 골랐는지는 바로 아래 내 말에 있다.
 */
const AskCard = ({ card, answered, disabled, typed = "", onPick, onAnswer, onAiTask, onSkill, onChangePlace }: Props) => {
  const [selected, setSelected] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [cancelled, setCancelled] = useState(false);
  const locked = answered || !!disabled;

  const toggle = (label: string) => {
    if (locked) return;
    if (!card.multiple) {
      onAnswer(askAnswerText([label], [text.trim(), typed.trim()].filter(Boolean).join(" ")));
      return;
    }
    setSelected((prev) => (prev.includes(label) ? prev.filter((l) => l !== label) : [...prev, label]));
  };

  const answer = askAnswerText(selected, text);
  const submit = () => {
    if (locked || !answer) return;
    onAnswer(askAnswerText([answer], typed));
  };
  useEffect(() => {
    if (!locked) onPick?.(answer);
  }, [answer, locked]); // eslint-disable-line react-hooks/exhaustive-deps
  const press = (option: TAlterAskCard["options"][number]) => {
    if (locked) return;
    if (option.skill && onSkill) onSkill(option.skill);
    else toggle(option.label);
  };

  const question = askQuestionText(card);
  const { title: ask, body } = askParts(question);
  const look = { tone: "agent", icon: "question" } as const;
  if (answered) return <ToneEnd {...look} text={card.plan?.task || ask} />;
  // 계획은 「진행」을 눌러야 시작하므로 취소는 카드를 접기만 한다. 서버에 보낼 것도 되돌릴 것도 없다.
  if (cancelled) return <ToneEnd {...look} text={`${card.plan?.task || ask} · ${i18n.t("alter:ask.planCancelled")}`} />;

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
      ariaLabel={ask}
      actions={
        <>
          {card.decideForMe && !ready ? (
            <button type="button" className={tone.soft} disabled={locked} onClick={() => onAnswer(askAnswerText([DECIDE_FOR_ME_TEXT], typed))}>
              {i18n.t("alter:ask.decide")}
            </button>
          ) : null}
          {card.plan ? (
            <button type="button" className={tone.soft} disabled={locked} onClick={() => setCancelled(true)}>
              {i18n.t("alter:ask.planCancel")}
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
      {body.length ? <AskBody lines={body} /> : null}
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
