import { useRef, useState } from "react";
import type { TStyleId } from "components/samples/drawSample";
import words from "./serverWords.json";

/** 스타일을 정하는 법: Alter가 고르거나(auto), 입히지 않거나(문서는 none, 발표·시트는 plain), 고른 스타일 */
export type TLookChoice = "auto" | "none" | "plain" | TStyleId;

const keyOf = (choice: TLookChoice) => `look${choice[0].toUpperCase()}${choice.slice(1)}`;
/** 설정 기록에 저장되는 값(서버 services/alterSetup.js가 허용하는 글). 화면에는 plainSetupWord로 그린다. */
const valueOf = (choice: TLookChoice) => Object.entries(words.setupWord).find(([, key]) => key === keyOf(choice))?.[0] ?? "";

/** 초안에 입힐 스타일의 설정 */
const useLookPrep = () => {
  const [choice, setChoice] = useState<TLookChoice>("auto");
  const sending = useRef(choice);
  sending.current = choice;
  return {
    choice,
    setChoice,
    /** 보낼 때의 값. leaveIt으로 바꾼 것이 다시 그리기 전에도 보인다. */
    get sent() {
      return sending.current;
    },
    get said() {
      return valueOf(sending.current);
    },
    /** 결과를 이어 고칠 때는 처음 고른 것에 묶지 않는다. 「칠판으로 바꿔 줘」가 들어야 한다. */
    leaveIt: () => {
      sending.current = "auto";
      setChoice("auto");
    },
  };
};

export type TLookPrep = ReturnType<typeof useLookPrep>;
export default useLookPrep;
