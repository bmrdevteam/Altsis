import i18n from "i18n";
import { useEffect, useId, useState } from "react";
import AlterStarIcon from "../AlterStarIcon";
import StepList, { stepLines } from "./StepList";
import { stepLineText } from "./stepView";
import { compactSteps, type TThinkingStep } from "./ThinkingLine";
import style from "./Live.module.scss";

/** 「문서 초안 작성 중 (1240자 수신)」을 하는 일과 오르는 수로 가른다. 「(2/3묶음)」은 하는 일이다. */
const splitCount = (text: string) => {
  const found = /^(.*\S)(\s*\([^()/]*\d[^()/]*\))$/.exec(text);
  return found ? { doing: found[1], count: found[2].replace(/\d{4,}/g, (n) => Number(n).toLocaleString()) } : { doing: text, count: "" };
};

/** 지금 하는 일 한 줄. 일이 바뀌면 위로 구르며 바뀌고, 수만 오르면 구르지 않는다. */
export const RollingText = ({ text }: { text: string }) => {
  const { doing, count } = splitCount(text.replace(/\.{2,}$/, "…"));
  const [shown, setShown] = useState({ doing, gone: "", turn: 0 });
  if (shown.doing !== doing) setShown({ doing, gone: shown.doing, turn: shown.turn + 1 });
  return (
    <span className={style.roll}>
      {shown.gone ? <span key={`gone-${shown.turn}`} className={style.gone} data-gone={shown.gone} aria-hidden onAnimationEnd={() => setShown((now) => ({ ...now, gone: "" }))} /> : null}
      <span key={shown.turn} className={shown.turn ? style.come : undefined}>
        <span className={style.shine}>
          {doing}
          {/* 오르는 수를 화면 읽기가 되풀이해 읽지 않게 한다 */}
          {count ? <span aria-hidden>{count}</span> : null}
        </span>
      </span>
    </span>
  );
};

/** 지난 시간. 바로 끝나는 일에는 보이지 않는다. */
const Elapsed = ({ since }: { since: number }) => {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const seconds = Math.floor((now - since) / 1000);
  return seconds >= 2 ? <span className={style.seconds} aria-hidden>{i18n.t("alter:live.seconds", { n: seconds })}</span> : null;
};

type Props = { steps: string[]; views?: TThinkingStep[]; /** 턴을 시작한 때 */ since: number };

/** 지금 하는 일을 말하는 글. 다른 언어로 옮길 글이 없는 줄은 일반 문구로 보인다. */
export const nowText = (steps: string[], views?: TThinkingStep[]) => {
  const last = steps[steps.length - 1];
  if (!last) return i18n.t("alter:live.thinking");
  return stepLineText(last, [...(views || [])].reverse().find((one) => String(one.text || "").trim() === last)?.view) || i18n.t("alter:stepLine.working");
};

/** 일하는 동안의 한 줄: 도는 별, 지금 하는 일, 지난 시간. 누르면 지금까지 한 일이 펼쳐진다. */
const LiveLine = ({ steps, views, since }: Props) => {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const list = compactSteps(steps);
  const lines = open ? stepLines(list, views, true) : [];
  return (
    <div>
      <div aria-live="polite">
      <button type="button" className={style.line} onClick={() => setOpen((value) => !value)} disabled={!list.length} aria-expanded={open && !!list.length} aria-controls={listId}>
        <AlterStarIcon size={22} state="thinking" />
        <span className={style.now}>
          <RollingText text={nowText(list, views)} />
        </span>
        {since ? <Elapsed since={since} /> : null}
      </button>
      </div>
      {lines.length ? (
        <div className={style.steps}>
          <StepList id={listId} lines={lines} live />
        </div>
      ) : null}
    </div>
  );
};

export default LiveLine;
