/**
 * 답 말풍선 아래 줄: 턴 결과 상태(OutcomeLine)와 「내 AI에 맡기기」(HandoffButton, Alter 요청함).
 * AlterPanel은 이 하나만 부른다(큰 파일 래칫: 답 아래에 붙는 것은 여기에 더한다).
 */
import OutcomeLine, { type TTurnOutcome } from "./OutcomeLine";
import HandoffButton from "./HandoffButton";
import { handoffOf } from "./handoff";

const AnswerFooter = ({
  outcome,
  cardPending,
  handoff,
}: {
  outcome?: TTurnOutcome | null;
  cardPending: boolean;
  handoff?: unknown;
}) => (
  <>
    <OutcomeLine outcome={outcome} cardPending={cardPending} />
    <HandoffButton handoff={handoffOf(handoff)} />
  </>
);

export default AnswerFooter;
