import { shortImages } from "./siteImages";

/**
 * iframe에 그린 홈페이지를 그 자리에서 고친다. 화면(도구 줄)과 문서 사이의 일만 맡고 React를 모른다.
 * 문서에 끼운 편집용 표시(data-site-edit)는 내보낼 때 뺀다.
 */
const MARK = "data-site-edit";
const PICKED = "data-site-picked";

/** 고치는 동안만 문서에 들어가는 스타일 */
const EDIT_CSS = `
body { outline: none; min-height: 100vh; }
[${PICKED}] { box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--site, #1d4ed8) 55%, #fff); }
img, .photo { cursor: pointer; }
`;

export type TSiteState = {
  /** 고른 칸이 화면에서 놓인 자리. 고르지 않았으면 null */
  section: { top: number; first: boolean; last: boolean; repeats: boolean } | null;
  /** 바꿀 수 있는 사진을 골랐는가 */
  photo: boolean;
  link: string;
  bold: boolean;
  /** 글 모양: p, h2, h3… */
  block: string;
  color: string;
  canUndo: boolean;
  canRedo: boolean;
};

type Options = {
  onEdit: () => void;
  onState: (state: TSiteState) => void;
  /** 붙여 넣거나 끌어다 놓은 그림 */
  onImage: (file: File) => void;
};

type TSnapshot = { body: string; color: string };

const closest = (node: Node | null, selector: string): HTMLElement | null => {
  const element = node && node.nodeType !== 1 ? node.parentElement : (node as Element | null);
  return element?.closest ? element.closest(selector) : null;
};

export const mountSite = (doc: Document, { onEdit, onState, onImage }: Options) => {
  const root = doc.documentElement;
  const style = doc.createElement("style");
  style.setAttribute(MARK, "");
  style.textContent = EDIT_CSS;
  doc.head.append(style);
  doc.body.contentEditable = "true";
  doc.body.spellcheck = false;

  let picked: HTMLElement | null = null;
  let photo: HTMLElement | null = null;
  /** 마지막으로 글에서 고른 자리. 도구 줄이나 창을 쓰는 동안 선택을 잃어도 여기에 쓴다. */
  let range: Range | null = null;
  const images = shortImages();
  doc.querySelectorAll<HTMLImageElement>('img[src^="data:"]').forEach((image) => {
    image.src = images.short(image.src);
  });
  const past: TSnapshot[] = [];
  const future: TSnapshot[] = [];
  let typedAt = 0;

  /** 칸들이 놓인 자리: body 안에 main 하나가 전부를 감싸면 그 안 */
  const holder = (): HTMLElement => {
    const main = doc.body.querySelector<HTMLElement>(":scope > main");
    return main && !doc.body.querySelector(":scope > section") ? main : doc.body;
  };
  const sectionOf = (node: Node | null): HTMLElement | null => {
    const parent = holder();
    let at: Node | null = node;
    while (at && at.parentNode !== parent) at = at.parentNode;
    return at?.nodeType === 1 ? (at as HTMLElement) : null;
  };
  /** 하나씩 늘릴 수 있는 것: 카드 묶음이나 표의 줄 */
  const repeatsIn = (section: HTMLElement | null) => section?.querySelector<HTMLElement>(".cards, tbody, table") ?? null;

  const unmarked = (html: string) => html.split(` ${PICKED}=""`).join("");
  const snapshot = (): TSnapshot => ({ body: unmarked(doc.body.innerHTML), color: root.style.getPropertyValue("--site") });
  const command = (name: string): boolean => {
    try {
      return doc.queryCommandState(name);
    } catch {
      return false;
    }
  };

  const report = () => {
    const at = doc.getSelection?.()?.anchorNode ?? null;
    onState({
      section: picked
        ? {
            top: picked.getBoundingClientRect().top,
            first: !picked.previousElementSibling,
            last: !picked.nextElementSibling,
            repeats: !!repeatsIn(picked),
          }
        : null,
      photo: !!photo,
      link: closest(at, "a")?.getAttribute("href") ?? "",
      bold: command("bold"),
      block: closest(at, "h1, h2, h3, h4, li, p")?.tagName.toLowerCase() ?? "p",
      color: root.style.getPropertyValue("--site").trim(),
      canUndo: past.length > 0,
      canRedo: future.length > 0,
    });
  };

  const pick = (section: HTMLElement | null, nextPhoto: HTMLElement | null = null) => {
    if (picked !== section) {
      picked?.removeAttribute(PICKED);
      section?.setAttribute(PICKED, "");
      picked = section;
    }
    photo = nextPhoto;
    report();
  };

  /** 바꾸기 전에 되돌릴 자리를 남긴다 */
  const mark = () => {
    past.push(snapshot());
    if (past.length > 100) past.shift();
    future.length = 0;
  };
  const edit = (change: () => unknown) => {
    mark();
    typedAt = 0;
    change();
    onEdit();
    report();
  };
  const travel = (from: TSnapshot[], to: TSnapshot[]) => {
    const next = from.pop();
    if (!next) return;
    to.push(snapshot());
    const index = picked ? Array.from(holder().children).indexOf(picked) : -1;
    doc.body.innerHTML = next.body;
    setColorValue(next.color);
    picked = null;
    typedAt = 0;
    onEdit();
    pick((holder().children[index] as HTMLElement) ?? null);
  };
  const setColorValue = (color: string) => {
    if (color) root.style.setProperty("--site", color);
    else root.style.removeProperty("--site");
    if (!root.getAttribute("style")) root.removeAttribute("style");
  };
  const undo = () => travel(past, future);
  const redo = () => travel(future, past);

  const keepRange = () => {
    const selection = doc.getSelection?.();
    if (selection?.rangeCount && doc.body.contains(selection.anchorNode)) range = selection.getRangeAt(0).cloneRange();
  };
  const restoreRange = () => {
    doc.body.focus({ preventScroll: true });
    const selection = doc.getSelection?.();
    if (!selection || !range || !doc.body.contains(range.startContainer)) return;
    selection.removeAllRanges();
    selection.addRange(range);
  };
  const run = (name: string, value?: string) => {
    restoreRange();
    doc.execCommand?.(name, false, value);
  };
  const place = (node: Node) => {
    const selection = doc.getSelection?.();
    if (!selection) return;
    const next = doc.createRange();
    next.selectNodeContents(node);
    selection.removeAllRanges();
    selection.addRange(next);
  };

  /** 표에서 Tab은 다음 칸으로 간다. 마지막 칸이면 줄을 더한다. */
  const tabInTable = (event: KeyboardEvent): boolean => {
    const cell = closest(doc.getSelection?.()?.anchorNode ?? null, "td, th");
    const table = cell?.closest("table");
    if (!cell || !table) return false;
    const cells = Array.from(table.querySelectorAll("td, th"));
    const next = cells.indexOf(cell) + (event.shiftKey ? -1 : 1);
    if (next >= cells.length) edit(() => addRepeat(table));
    const target = table.querySelectorAll("td, th")[Math.max(0, next)];
    if (target) place(target);
    return true;
  };
  const addRepeat = (list: HTMLElement) => {
    const items = list.tagName === "TABLE" ? list.querySelectorAll("tr") : list.children;
    const last = items[items.length - 1];
    if (!last) return;
    const copy = last.cloneNode(true) as HTMLElement;
    if (last.tagName === "TR") {
      Array.from(copy.children).forEach((cell) => {
        cell.innerHTML = "<br>";
      });
    }
    last.after(copy);
  };

  const listeners: [string, (event: any) => void, boolean?][] = [
    ["mousedown", (event: MouseEvent) => pick(sectionOf(event.target as Node), closest(event.target as Node, "img, .photo"))],
    ["click", (event: MouseEvent) => closest(event.target as Node, "a") && event.preventDefault()],
    [
      "selectionchange",
      () => {
        keepRange();
        const section = sectionOf(doc.getSelection?.()?.anchorNode ?? null);
        if (section && section !== picked) pick(section);
        else report();
      },
    ],
    ["scroll", report, true],
    [
      "beforeinput",
      (event: InputEvent) => {
        if (event.inputType === "historyUndo" || event.inputType === "historyRedo") {
          event.preventDefault();
          return event.inputType === "historyUndo" ? undo() : redo();
        }
        const now = Date.now();
        if (now - typedAt > 700) mark();
        typedAt = now;
        return undefined;
      },
    ],
    [
      "input",
      () => {
        onEdit();
        report();
      },
    ],
    [
      "keydown",
      (event: KeyboardEvent) => {
        if (event.key === "Tab" && tabInTable(event)) return event.preventDefault();
        if (!(event.ctrlKey || event.metaKey) || event.altKey) return undefined;
        const key = event.key.toLowerCase();
        const action =
          key === "z" ? (event.shiftKey ? redo : undo) : key === "y" ? redo : key === "b" ? () => edit(() => run("bold")) : null;
        if (!action) return undefined;
        event.preventDefault();
        return action();
      },
    ],
    [
      "paste",
      (event: ClipboardEvent) => {
        event.preventDefault();
        const image = Array.from(event.clipboardData?.files || []).find((file) => file.type.startsWith("image/"));
        if (image) return onImage(image);
        const text = event.clipboardData?.getData("text/plain");
        return text && edit(() => run("insertText", text));
      },
    ],
    ["dragstart", (event: DragEvent) => event.preventDefault()],
    ["dragover", (event: DragEvent) => event.preventDefault()],
    [
      "drop",
      (event: DragEvent) => {
        event.preventDefault();
        const image = Array.from(event.dataTransfer?.files || []).find((file) => file.type.startsWith("image/"));
        if (!image) return;
        pick(sectionOf(event.target as Node), closest(event.target as Node, "img, .photo"));
        onImage(image);
      },
    ],
  ];
  listeners.forEach(([name, listener, capture]) => doc.addEventListener(name, listener, capture));
  doc.execCommand?.("defaultParagraphSeparator", false, "p");
  report();

  return {
    /** 지금 문서. 편집용 표시는 뺀다. */
    read: (): string => {
      const copy = root.cloneNode(true) as HTMLElement;
      copy.querySelectorAll(`[${MARK}], meta[http-equiv]`).forEach((element) => element.remove());
      copy.querySelectorAll(`[${PICKED}]`).forEach((element) => element.removeAttribute(PICKED));
      const body = copy.querySelector("body");
      ["contenteditable", "spellcheck"].forEach((name) => body?.removeAttribute(name));
      return `<!DOCTYPE html>\n${images.full(copy.outerHTML)}`;
    },
    undo,
    redo,
    bold: () => edit(() => run("bold")),
    setBlock: (tag: string) => edit(() => run("formatBlock", `<${tag}>`)),
    setColor: (color: string) => edit(() => setColorValue(color)),
    /** 고른 칸 다음에(없으면 맨 끝에) 새 칸을 넣는다 */
    addSection: (html: string) =>
      edit(() => {
        const box = doc.createElement("div");
        box.innerHTML = html;
        const next = box.firstElementChild as HTMLElement | null;
        if (!next) return;
        if (picked) picked.after(next);
        else holder().append(next);
        pick(next);
        next.scrollIntoView?.({ block: "center" });
      }),
    moveSection: (step: -1 | 1) => {
      const beside = step < 0 ? picked?.previousElementSibling : picked?.nextElementSibling;
      if (!picked || !beside) return;
      edit(() => {
        if (step < 0) beside.before(picked!);
        else beside.after(picked!);
        picked!.scrollIntoView?.({ block: "nearest" });
      });
    },
    copySection: () => {
      if (!picked) return;
      edit(() => {
        const copy = picked!.cloneNode(true) as HTMLElement;
        copy.removeAttribute(PICKED);
        picked!.after(copy);
        pick(copy);
      });
    },
    removeSection: () => {
      if (!picked) return;
      edit(() => {
        const gone = picked!;
        pick(null);
        gone.remove();
      });
    },
    /** 고른 칸의 카드나 표에 하나를 더하거나 뺀다 */
    repeat: (step: -1 | 1) => {
      const list = repeatsIn(picked);
      const items = list?.tagName === "TABLE" ? list.querySelectorAll("tr") : list?.children;
      if (!list || !items || (step < 0 && items.length < 2)) return;
      edit(() => (step > 0 ? addRepeat(list) : items[items.length - 1].remove()));
    },
    setLink: (url: string) =>
      edit(() => {
        const anchor = closest(range?.startContainer ?? null, "a");
        if (anchor && url) anchor.setAttribute("href", url);
        else if (anchor) anchor.replaceWith(...Array.from(anchor.childNodes));
        else if (url) run("createLink", url);
      }),
    /** 고른 사진을 바꾸거나, 고른 자리에(없으면 고른 칸 끝에) 넣는다 */
    setImage: (data: string, alt: string) => {
      const image = doc.createElement("img");
      image.src = images.short(data);
      image.alt = alt;
      if (photo?.isConnected) {
        const old = photo;
        edit(() => {
          if (old.tagName === "IMG") image.className = old.className;
          if (!image.className) image.removeAttribute("class");
          old.replaceWith(image);
          photo = image;
        });
        return;
      }
      edit(() => {
        const at = range && (picked ?? doc.body).contains(range.endContainer) ? range.cloneRange() : null;
        if (!at) return (picked ?? holder()).append(image);
        at.collapse(false);
        return at.insertNode(image);
      });
    },
    dispose: () => {
      listeners.forEach(([name, listener, capture]) => doc.removeEventListener(name, listener, capture));
      images.dispose();
    },
  };
};

export type TSiteEngine = ReturnType<typeof mountSite>;
