import { useCallback, useEffect, useRef } from "react";
import type { TAlterPageContext, TAlterSkillId } from "contexts/alterContext";

const CLOSED = { deckOpen: false, deckView: null, sheetOpen: false, sheetView: null, siteOpen: false, siteView: null };

/**
 * 에이전트에게는 양식 안의 칸이 닫힌 것으로 알린다. 양식은 학생도 쓰는 곳이라 초안은 교사가 고르는 스킬로만 연다.
 * 그 칸의 종류(sourceField)를 함께 알려, 서버가 새 글에 만들지 않고 그 스킬로 안내하게 한다.
 */
export const agentKeepsOut = (page: TAlterPageContext | null) => (page?.openSource ? { ...CLOSED, sourceField: page.openSource.skill } : {});

type Params = {
  page: TAlterPageContext | null;
  selected: TAlterSkillId;
  /** 이 사람이 고를 수 있는 스킬 */
  chips: TAlterSkillId[];
  select: (skill: TAlterSkillId) => void;
};

/**
 * 화면 안의 발표·시트·홈페이지 칸을 쓰기 시작하면 그 스킬을 고르고, 칸을 떠나면 고르던 것으로 돌아간다.
 * 돌려주는 함수: 지난 대화를 열 때 고를 스킬. 쓰는 칸이 있으면 그 대화의 마지막 스킬보다 칸의 스킬이 먼저다.
 */
const useOpenSourceSkill = ({ page, selected, chips, select }: Params) => {
  const open = page?.openSource?.focused ? page.openSource.skill : null;
  const latest = useRef({ open, selected, chips, select });
  latest.current = { open, selected, chips, select };
  useEffect(() => {
    const { selected: before, chips: allowed, select: pick } = latest.current;
    if (!open || open === before || !allowed.includes(open)) return undefined;
    pick(open);
    return () => {
      if (latest.current.selected === open) latest.current.select(before);
    };
  }, [open]);
  return useCallback((last: TAlterSkillId): TAlterSkillId => {
    const { open: inUse, chips: allowed } = latest.current;
    return inUse && allowed.includes(inUse) ? inUse : last;
  }, []);
};

export default useOpenSourceSkill;
