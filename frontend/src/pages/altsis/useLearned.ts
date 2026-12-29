import { useCallback, useState } from "react";
import { accountLocal, storageAccount } from "utils/accountStorage";

const DONE = "altsis.learned";

/** 로그인한 사람의 진도는 그 계정에, 로그인하지 않은 사람의 진도는 이 기기에 둔다. 저장이 막혀도 보는 동안은 기억한다. */
const box = () => (storageAccount() ? accountLocal : window.localStorage);
const read = (): string[] => {
  try {
    const saved = JSON.parse(box().getItem(DONE) || "[]");
    return Array.isArray(saved) ? saved.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
};
const write = (ids: string[]) => {
  try {
    box().setItem(DONE, JSON.stringify(ids));
  } catch (err) {
    console.warn("Could not save lesson progress", err);
  }
};

/** 마친 강의 */
export const useLearned = () => {
  const [learned, setLearned] = useState<string[]>(read);
  const mark = useCallback((id: string, done: boolean) => {
    setLearned((before) => {
      const next = before.filter((one) => one !== id).concat(done ? id : []);
      write(next);
      return next;
    });
  }, []);
  return { learned, mark };
};
