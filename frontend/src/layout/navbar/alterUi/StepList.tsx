import AnswerIcon from "./answerIcons";
import OriginalText from "./OriginalText";
import { stepLineParts, stepLineText, type TStepView } from "./stepView";
import { isFailedLine, type TThinkingStep } from "./thinkingSteps";
import answer from "./AnswerActions.module.scss";
import style from "./StepList.module.scss";

export type TStepLine = { name: string; result?: string; original?: string; failed?: boolean };

/** 도구 결과 줄은 「이름: 결과」 꼴이다(alter:stepLine.result, 서버 toolStepText). 이름이 이보다 길면 이름이 아니라 글이다. */
const NAME_MAX = 40;

/** 단계 글을 화면 언어의 이름과 결과로 나눈다. */
export const stepLines = (steps: string[], views: TThinkingStep[] | undefined, live = false): TStepLine[] => {
  const viewOf = new Map<string, TStepView | undefined>((views || []).map((one) => [String(one.text || "").trim(), one.view]));
  return steps
    .map((step, at) => {
      const view = viewOf.get(step);
      const last = live && at === steps.length - 1;
      const { text, original } = last ? { text: stepLineText(step, view), original: undefined } : stepLineParts(step, view);
      const cut = text.indexOf(": ");
      const named = cut > 0 && cut <= NAME_MAX;
      return {
        // 끝난 단계에는 「…」을 남기지 않는다.
        name: named ? text.slice(0, cut) : last ? text : text.replace(/(\.{2,}|…)$/, ""),
        result: named ? text.slice(cut + 2) : undefined,
        original,
        failed: view ? view.status === "error" : isFailedLine(step),
      };
    })
    .filter((line) => line.name);
};

type Props = {
  lines: TStepLine[];
  /** 마지막 단계를 아직 하는 중인가 */
  live?: boolean;
  id?: string;
  hidden?: boolean;
};

/** 한 일을 위에서 아래로 잇는 목록: 끝난 단계는 체크, 하는 중인 단계는 도는 고리. 이름은 흐리게, 알아낸 것은 그 아래에 또렷하게. */
const StepList = ({ lines, live, id, hidden }: Props) => (
  <ol id={id} hidden={hidden} className={style.list}>
    {lines.map((line, at) => {
      const now = !!live && at === lines.length - 1;
      return (
        <li key={`${at}-${line.name}`} className={now ? style.now : undefined}>
          <span className={`${style.mark} ${now ? style.busy : line.failed ? style.failed : ""}`} aria-hidden>
            {now ? null : <AnswerIcon name={line.failed ? "close" : "check"} size={12} />}
          </span>
          <span className={style.text}>
            <span className={style.name}>{line.name}</span>
            {line.result ? (
              <>
                {/* 읽거나 복사할 때는 두 줄이 붙지 않게 한다 */}
                <span className={answer.srOnly}>: </span>
                <span className={style.result}>{line.result}</span>
              </>
            ) : null}
            <OriginalText text={line.original} />
          </span>
        </li>
      );
    })}
  </ol>
);

export default StepList;
