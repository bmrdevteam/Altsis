import { createContext, useContext } from "react";

/** 이음오피스의 화면 말 자리. 빈 자리 안내 글만 쓰므로 앱이 준 글을 그대로 돌려준다. */
export const WordsContext = createContext<Record<string, string>>({});

export const useI18n = () => {
  const words = useContext(WordsContext);
  return { t: (key: string) => words[key] ?? "" };
};
