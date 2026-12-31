import { useRef, useSyncExternalStore } from "react";
import answer from "./AnswerActions.module.scss";
import { cutForDrawing } from "./liveCut";
import LiveLine from "./LiveLine";
import LiveText from "./LiveText";
import type { TLiveTurn } from "./liveTurn";
import type { TThinkingStep } from "./ThinkingLine";

type Props = { turn: TLiveTurn; steps: string[]; views?: TThinkingStep[]; onDraw: () => void };

/** 답을 만드는 동안의 자리: 쓰기 전에는 지금 하는 일 한 줄, 쓰기 시작하면 이어 나오는 글. */
const LiveTurn = ({ turn, steps, views, onDraw }: Props) => {
  const text = useSyncExternalStore(turn.subscribe, turn.text);
  const writing = !!cutForDrawing(text);
  // 글이 나온 뒤에 새로 하는 일(끊긴 답 찾기 등)은 글 아래에 다시 한 줄로 보인다.
  const last = steps[steps.length - 1] || "";
  const before = useRef(last);
  if (!writing) before.current = last;
  const busy = writing && last !== before.current;
  if (!turn.since()) return null; // 답이 들어왔다
  return (
    <>
      {writing ? (
        <div className={answer.answer}>
          <div className={answer.plain}>
            <span className={answer.srOnly}>Alter</span>
            <LiveText
              text={text}
              from={turn.drawn()}
              live
              star={!busy}
              onDraw={(count) => {
                turn.setDrawn(count);
                onDraw();
              }}
            />
          </div>
        </div>
      ) : null}
      {writing && !busy ? null : <LiveLine steps={steps} views={views} since={turn.since()} />}
    </>
  );
};

export default LiveTurn;
