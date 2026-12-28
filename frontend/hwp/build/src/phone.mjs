/**
 * 화면 자판이 떠 화면이 낮을 때 쓰는 도구 한 줄(altsis.css의 「낮은 화면」)의 맨 앞 단추: 메뉴, 되돌리기, 다시 실행.
 * 나머지 도구는 편집기의 서식 줄과 단추 줄을 CSS가 한 줄로 이어 붙인다.
 */
const ICONS = {
  menu: "M4 7h16M4 12h16M4 17h16",
  "edit:undo": "M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3",
  "edit:redo": "m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3",
};
const button = (name, label) => {
  const made = document.createElement("button");
  made.type = "button";
  made.title = label;
  made.setAttribute("aria-label", label);
  made.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;
  return made;
};

export const addPhoneKeys = (run) => {
  const header = document.getElementById("studio-header");
  const menus = document.getElementById("menu-bar");
  const nameOf = (id) => menus.querySelector(`[data-cmd="${id}"] .md-label`)?.textContent ?? "";
  const keys = document.createElement("div");
  keys.id = "altsis-keys";

  const menu = button("menu", menus.getAttribute("aria-label") ?? "");
  const show = (on) => {
    header.toggleAttribute("data-menus", on);
    menu.setAttribute("aria-expanded", String(on));
    header.scrollLeft = 0;
  };
  menu.addEventListener("click", () => show(!header.hasAttribute("data-menus")));
  keys.append(menu);
  for (const id of ["edit:undo", "edit:redo"]) {
    const key = button(id, nameOf(id));
    key.addEventListener("click", () => run(id));
    keys.append(key);
  }
  // 누르는 동안 글 넣는 자리가 초점을 잃으면 자판이 내려간다(아래 메뉴도 같다)
  keys.addEventListener("mousedown", (event) => event.preventDefault());
  header.prepend(keys);
  show(false);

  // 손가락으로 다른 메뉴를 누르면 편집기는 올라온 것(mouseenter)으로 열고 누른 것(mousedown)으로 도로 닫는다
  let touched = false;
  window.addEventListener("pointerdown", (event) => (touched = event.pointerType === "touch"), true);
  menus.addEventListener("mouseenter", (event) => touched && event.target.matches?.(".menu-title") && event.stopPropagation(), true);

  menus.addEventListener("mousedown", (event) => touched && event.preventDefault());

  // 메뉴에서 고르거나 문서를 누르면 도구 줄로 돌아온다
  menus.addEventListener("click", (event) => event.target.closest("[data-cmd]:not(.disabled)") && show(false));
  document.getElementById("editor-area").addEventListener("mousedown", () => show(false));
};
