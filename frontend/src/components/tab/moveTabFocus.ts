import { KeyboardEvent } from "react";

/** 탭 줄의 화살표·Home·End. 초점만 옮기고 고르지는 않는다(주소와 화면이 지나칠 때마다 바뀌지 않게). */
const moveTabFocus = (event: KeyboardEvent<HTMLElement>) => {
  const tabs = Array.from(event.currentTarget.closest('[role="tablist"]')?.querySelectorAll<HTMLElement>('[role="tab"]') ?? []);
  const at = tabs.indexOf(event.currentTarget);
  const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: -1 }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  tabs.at(next % tabs.length)?.focus();
};

export default moveTabFocus;
