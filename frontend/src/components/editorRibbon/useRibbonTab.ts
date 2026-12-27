import { useState } from "react";
import { HOME, meetContext, pickTab } from "./ribbonTab";

/** 열린 탭과 바꾸는 함수. context는 지금 고른 것(표·도형…)의 탭 이름이다. */
const useRibbonTab = (context: string | null = null, opens = true): [string, (tab: string) => void] => {
  const [place, setPlace] = useState(HOME);
  const now = meetContext(place, context, opens);
  if (now !== place) setPlace(now);
  return [now.tab, (tab) => setPlace((held) => pickTab(held, tab))];
};

export default useRibbonTab;
