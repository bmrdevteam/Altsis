/** 글 칸을 글 길이에 맞춰 늘린다(#2550). ref와 onChange에서 부른다. */
export const autoGrow = (el: HTMLTextAreaElement | null) => {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
};
