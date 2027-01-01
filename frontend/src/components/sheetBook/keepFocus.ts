/**
 * 시트가 열리는 동안 초점을 있던 자리에 둔다. 엔진은 `disableAutoFocus`를 줘도 첫 칸을 고르며 자기 입력 자리에 초점을 줘서,
 * 다른 칸에 쓰던 글이 끊기고 화면이 시트로 끌려 내려간다. 입력 자리는 body에 만들어졌다가 시트 안으로 옮겨진다.
 * @returns 다 열린 뒤 부를 끝내기
 */
export const keepFocus = (root: HTMLElement): (() => void) => {
  const isOwnInput = (target: HTMLElement) =>
    root.contains(target) || target.closest('[id^="univer-doc-selection-container"]')?.parentElement === document.body;
  const giveBack = ({ target, relatedTarget }: FocusEvent) => {
    if (!(target instanceof HTMLElement) || !isOwnInput(target)) return;
    target.blur();
    if (relatedTarget instanceof HTMLElement) relatedTarget.focus({ preventScroll: true });
  };
  const stop = () => {
    document.removeEventListener("focusin", giveBack, true);
    root.removeEventListener("pointerdown", stop, true);
  };
  document.addEventListener("focusin", giveBack, true);
  root.addEventListener("pointerdown", stop, true);
  return stop;
};

/** 시트 밖의 칸(파일 이름, Alter에게 쓰는 글)에 쓰는 중인가 */
export const isWritingOutside = (root: HTMLElement): boolean => {
  const held = document.activeElement;
  return !!held && !root.contains(held) && held.matches('input, textarea, select, [contenteditable="true"]');
};
