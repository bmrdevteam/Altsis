import { useCallback, useMemo, useState } from "react";
import type { TAlterPageContext, TAlterSkillId } from "./alterContext";
import type { TAlterSourcePage } from "./alterSourcePage";

/** 화면 안에 열린 발표·시트·홈페이지 칸(활동 양식의 칸, 템플릿 창) */
export type TOpenSource = {
  /** 칸 이름 */
  label: string;
  skill: TAlterSkillId;
  /** 그 칸을 읽고 초안을 넣는 길 */
  page: TAlterSourcePage;
};
export type TOpenSourceHandle = {
  /** 사용자가 이 칸을 쓰고 있는가 */
  focus: (on: boolean) => void;
  leave: () => void;
};
type TEntry = TOpenSource & { id: number; /** 마지막으로 쓴 차례. 아직 안 썼으면 0 */ used: number; focused: boolean };

/** 마지막으로 쓴 칸. 아무 칸도 쓰지 않았으면 먼저 열린 칸 */
const currentOf = (entries: TEntry[]) => entries.reduce<TEntry | null>((best, entry) => (best && best.used >= entry.used ? best : entry), null);

/** 쓰는 중인 칸의 스킬은 맨 앞에, 아니면 화면의 스킬 뒤(챗봇 앞)에 둔다. */
const skillsWith = (skills: TAlterSkillId[], { skill, focused }: TEntry): TAlterSkillId[] => {
  const rest = skills.filter((id) => id !== skill);
  const drafts = rest.filter((id) => id !== "chat");
  return focused ? [skill, ...rest] : [...drafts, skill, ...rest.slice(drafts.length)];
};

const withSource = (page: TAlterPageContext, entry: TEntry): TAlterPageContext => ({
  ...page,
  ...entry.page,
  openSource: { label: entry.label, skill: entry.skill, focused: entry.focused },
  suggestedSkills: skillsWith(page.suggestedSkills, entry),
});

let lastId = 0;
let lastUse = 0;

/**
 * 화면 문맥을 쌓아 두고, 그 위에 열린 발표·시트·홈페이지 칸을 얹는다.
 * 뒤에 올린 화면이 내려가면 아직 떠 있는 앞 화면의 문맥으로 돌아간다(#2598: 고치기 창이 닫히면 보드 문맥이 비었다).
 * 칸은 화면을 대신하지 않으므로(양식 응답은 그대로 양식 응답이다) 화면 문맥이 바뀌어도 대화가 끊기지 않는다.
 */
const usePageContexts = () => {
  const [pages, setPages] = useState<{ id: number; ctx: TAlterPageContext }[]>([]);
  const [sources, setSources] = useState<TEntry[]>([]);

  const registerPageContext = useCallback((ctx: TAlterPageContext) => {
    const id = ++lastId;
    setPages((held) => [...held, { id, ctx }]);
    return () => setPages((held) => held.filter((entry) => entry.id !== id));
  }, []);

  const registerOpenSource = useCallback((source: TOpenSource): TOpenSourceHandle => {
    const id = ++lastId;
    setSources((held) => [...held, { ...source, id, used: 0, focused: false }]);
    return {
      focus: (on) =>
        setSources((held) =>
          held.some((entry) => entry.id === id && entry.focused !== on)
            ? held.map((entry) => (entry.id === id ? { ...entry, focused: on, used: on ? ++lastUse : entry.used } : entry))
            : held
        ),
      leave: () => setSources((held) => held.filter((entry) => entry.id !== id)),
    };
  }, []);

  const page = pages[pages.length - 1]?.ctx ?? null;
  const pageContext = useMemo(() => {
    const source = currentOf(sources);
    return page && source ? withSource(page, source) : page;
  }, [page, sources]);

  return { pageContext, registerPageContext, registerOpenSource };
};

export default usePageContexts;
