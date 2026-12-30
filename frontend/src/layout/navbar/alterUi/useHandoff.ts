/**
 * 고른 스킬이 못 하는 일(문서 칩에서 웹 검색 등)은 서버가 에이전트로 넘기는 카드를 보낸다. 고를 것이 「에이전트로」 하나뿐이면
 * 누르기를 기다리지 않고 바로 잇는다. 이 화면의 다른 스킬도 고를 수 있거나, 사용자가 챗봇을 고른 대화면 묻는다.
 */
import { useEffect, useRef } from "react";
import type { TAlterSkillId } from "contexts/alterContext";
import type { ChatMessage } from "./chatMessage";
import { isDraftPrepSkill } from "./draftUi";
import { isHandoffAsk } from "./askCard";

/** 바로 이을 말. 방금 받은 답(id 「a-」)만 본다: 다시 연 대화의 옛 카드가 저절로 돌면 안 된다. */
export const handoffNow = (last?: ChatMessage): string => {
  const options = last?.ask?.options || [];
  const live = last?.role === "assistant" && String(last.id || "").startsWith("a-") && !!last.skill && isDraftPrepSkill(last.skill as TAlterSkillId);
  return live && isHandoffAsk(last?.ask) && options.length === 1 && !options[0].skill ? options[0].label : "";
};

type Props = { last?: ChatMessage; isWorking: boolean; run: (text: string, asked?: ChatMessage) => void };

const useHandoff = ({ last, isWorking, run }: Props) => {
  const sent = useRef("");
  useEffect(() => {
    const text = isWorking ? "" : handoffNow(last);
    if (!last || !text || sent.current === last.id) return;
    sent.current = last.id;
    run(text, last);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 답이 그려지고 작업 표시가 풀린 뒤 한 번만
  }, [last, isWorking]);
};

export default useHandoff;
