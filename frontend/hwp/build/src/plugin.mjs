/**
 * 이음오피스의 편집기 플러그인을 감싸, Altsis 화면이 쓰는 손잡이(window.altsisHwp)를 더한다.
 * 편집기는 Altsis와 같은 주소의 iframe이라 화면이 바로 부른다. 읽는 일은 모두 곧바로 끝난다:
 * 칸이 사라지는 순간에도 마지막 내용을 넘겨야 하기 때문이다.
 */
import ieumPlugin, { agentPlugin } from "@ieum/plugin/agent-plugin.mjs";
import { formatOf, isLocked, readable } from "./facts.mjs";
import { addPhoneKeys } from "./phone.mjs";
import { keepOf, savedBytes } from "./save.mjs";
import "./altsis.css";

/** 여러 자리에서 비밀번호로 연 문서인지 알려 주는 이름(이음오피스 rhwp-patches.mjs의 PASSWORD_FLAG) */
const PASSWORD_FLAG = "passwordProtected";
/** 배치만 다시 셈한 것은 고친 것이 아니다 */
const LAYOUT_ONLY = new Set(["input-handler-resumable-pagination"]);
/** 편집기 안의 다른 화면을 여는 것들. Altsis에는 그 화면이 없다. */
const WITHOUT_SCREEN = /^(ieum:(memo|workpane|biblio|citation|macro|toc|index|refs?|easy-words|form-check|submission|split-window)|file:(new|open|save|print|recent)|edit:document-history|view:(theme|skin)-|tool:|insert:comment)/;

/** 메뉴와 단추 줄에서 Altsis에 없는 화면을 여는 것을 빼고, 그러고 남은 빈 묶음과 겹친 줄도 걷는다 */
const tidy = (commands) => {
  commands.getAllIds().filter((id) => WITHOUT_SCREEN.test(id)).forEach((id) => commands.unregister(id));
  document.querySelectorAll("#menu-bar [data-cmd], #icon-toolbar [data-cmd]").forEach((row) => {
    if (WITHOUT_SCREEN.test(row.dataset.cmd)) row.remove();
  });
  document.querySelectorAll("#menu-bar .md-sub, #menu-bar .menu-item").forEach((group) => {
    if (!group.querySelector("[data-cmd]")) group.remove();
  });
  document.querySelectorAll("#menu-bar .md-sep").forEach((line) => {
    const next = line.nextElementSibling;
    if (!line.previousElementSibling || !next || next.matches(".md-sep")) line.remove();
  });
};

/** 영어 화면에서는 글자 모양 단추의 한글도 영어 글자로 */
const LATIN = { 가: "A", 간: "U", 카: "S" };
const latinIcons = () => {
  if (!document.documentElement.lang.startsWith("en")) return;
  const walk = document.createTreeWalker(document.getElementById("studio-root") ?? document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) walk.currentNode.data = LATIN[walk.currentNode.data.trim()] ?? walk.currentNode.data;
};

const install = (host, ieum) => {
  let keep = null;
  let format = "hwpx";
  const listeners = new Set();
  let quiet = true;
  const tell = (reason) => {
    if (quiet || LAYOUT_ONLY.has(reason)) return;
    listeners.forEach((listener) => listener());
  };
  host.events.on("document-mutated", tell);
  host.events.on("document-dirty-changed", (change) => change?.dirty && tell());

  const studio = window.rhwpStudio.altsis;
  window.altsisHwp = {
    /** 문서를 연다. 비밀번호가 걸린 문서와 배포용 문서는 열지 않는다(저장하면 그 잠금이 풀린다). */
    open: async (bytes, name) => {
      quiet = true;
      format = formatOf(bytes);
      if (isLocked(bytes)) throw new Error("HWP_PROTECTED");
      const read = readable(bytes).bytes;
      keep = keepOf(read, format);
      const { pageCount } = await studio.load(read, name);
      if (host.automation.getContext()[PASSWORD_FLAG] === true) throw new Error("HWP_PROTECTED");
      // 파일 이름과 연 시간은 Altsis 화면에 쓰지 않는다
      document.getElementById("sb-message")?.replaceChildren();
      quiet = false;
      return { pageCount };
    },
    /** 지금 문서의 파일과 글 */
    read: () => ({ bytes: savedBytes({ studio, ieum, format, keep }), text: ieum.readText().trim() }),
    text: () => ieum.readText().trim(),
    onEdit: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    /** 저장과 인쇄는 Altsis의 것이다. 편집기에 있던 것은 뺐다. */
    onHostKeys: ({ KeyS: save, KeyP: print }) => {
      window.addEventListener(
        "keydown",
        (event) => {
          const run = { KeyS: save, KeyP: print }[event.code];
          if (!run || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
          event.preventDefault();
          event.stopImmediatePropagation();
          if (!event.repeat) run();
        },
        true,
      );
    },
    /** 밝은·어두운 화면과 Altsis의 색(altsis.css가 쓴다) */
    theme: (mode, colors) => {
      studio.theme(mode);
      Object.entries(colors).forEach(([name, value]) => document.documentElement.style.setProperty(`--altsis-${name}`, value));
    },
    run: (id, params) => host.automation.execute(id, params),
  };
  tidy(studio.commands());
  latinIcons();
  addPhoneKeys((id) => host.automation.execute(id));
  document.documentElement.dataset.altsis = "";
};

const wrapped = {
  ...ieumPlugin,
  ...agentPlugin,
  activate(host) {
    const ieum = agentPlugin.activate(host);
    install(host, ieum);
    return ieum;
  },
};
export { wrapped as agentPlugin };
export default wrapped;
