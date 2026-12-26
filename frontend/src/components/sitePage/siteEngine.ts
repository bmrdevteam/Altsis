import { elementClip, pasteHtml, pasteOp } from "./ieum/elementClip";
import { mountInspector } from "./ieum/inspector";
import { ElementFingerprint, FromInspector, InspectorCommand, TextEditCommit, TextRange } from "./ieum/inspectorProtocol";
import { HtmlOp } from "./ieum/ops";
import { childrenOf, elementCovering, ElementEntry } from "./ieum/parseMap";
import { siteClipboard } from "./siteClipboard";
import { siteDraw } from "./siteDraw";
import { releaseLive } from "./siteLive";
import { cleanPart } from "./sitePage";
import { TSiteSource } from "./siteSource";
import { isPhoto, TSiteState, TStyles } from "./siteState";
import { dropOps, placeOp, removeOp, sectionOf, stepOp, unitOf } from "./siteTree";

type Options = {
  onEdit: () => void;
  onState: (state: TSiteState) => void;
  /** 붙여 넣거나 끌어다 놓은 그림 */
  onImage: (file: File) => void;
  /** 머리(스타일)까지 달라져 iframe을 새로 그려야 한다 */
  onRedraw: () => void;
};

const STYLE_COMMIT_MS = 400;
const FRAME_TAGS = /^(?:html|head|body)$/;
const WORD_STYLES = /^(?:color|background-color|font-)/;
const BOLD_TAGS = /^(?:strong|b)$/;

/**
 * iframe에 그린 홈페이지와 그 글(siteSource)을 잇는다. 누르고 끌고 글을 치는 일은 검사기(ieum/inspector)가 받고,
 * 여기서는 그 결과를 글에 적은 뒤 화면을 맞춘다. 도구 줄이 시키는 일도 같은 길로 간다. React를 모른다.
 */
export const mountSite = (frame: Window, site: TSiteSource, { onEdit, onState, onImage, onRedraw }: Options) => {
  const doc = frame.document;
  let pick: ElementFingerprint | null = null;
  let extras: number[] = [];
  let words: TextRange | null = null;
  let dragging = false;
  /** 화면에는 보였지만 아직 글에 적지 않은 모양 */
  let poked: TStyles = {};
  let timer: number | undefined;

  /* ── 검사기가 보내는 것 ── */

  // 검사기가 제 일을 끝낸 뒤에 받는다. 그 사이에 화면을 바꾸면 검사기가 들고 있던 요소가 사라진다.
  const queue: FromInspector[] = [];
  let closed = false;
  const drain = () => {
    for (let message = queue.shift(); message; message = queue.shift()) receive(message);
  };
  const inspector = mountInspector(frame, (message) => {
    if (!closed && queue.push(message) === 1) void Promise.resolve().then(drain);
  });

  const entryOf = (sid: number | null | undefined): ElementEntry | undefined => (sid == null ? undefined : site.map().bySid.get(sid));
  const pickPath = () => entryOf(pick?.sid)?.path ?? null;
  /** 고른 요소들. 처음 고른 것이 앞에 온다. */
  const picked = (): number[] => (pick ? [pick.sid, ...extras.filter((sid) => entryOf(sid))] : []);
  const htmlSid = () => site.map().elements.find((entry) => entry.tag === "html")?.sid ?? null;

  const report = () => {
    const element = pick && inspector.elementOf(pick.sid);
    onState({
      pick: pick && {
        ...pick,
        count: picked().length,
        photo: isPhoto(pick),
        link: element?.closest("a")?.getAttribute("href") ?? "",
      },
      words: !!words,
      dragging,
      color: doc.documentElement.style.getPropertyValue("--site").trim(),
      canUndo: site.canUndo(),
      canRedo: site.canRedo(),
    });
  };
  const choose = (sid: number | null) => {
    pick = inspector.select(sid);
    extras = [];
    words = null;
    report();
  };

  /* ── 글에 적고 화면을 맞추기 ── */

  const screen = siteDraw(frame, site, inspector);
  const draw = () => {
    if (!screen.draw()) onRedraw();
  };
  const startingAt = (at: number): number | null => {
    const entry = elementCovering(site.map(), at, at + 1);
    return entry && !FRAME_TAGS.test(entry.tag) ? entry.sid : null;
  };

  /** 화면이 이미 그 모양이면 글에만 적는다 */
  const write = (ops: HtmlOp[]): boolean => {
    if (site.run(ops, pickPath()) === null) return false;
    onEdit();
    return true;
  };
  /** 글에 적고 다시 그린 뒤, 고친 자리(landed)나 고르던 것(same)을 고른다 */
  const change = (ops: HtmlOp[], follow: "landed" | "same" | "none" = "landed"): boolean => {
    const at = site.run(ops, pickPath());
    if (at === null) return false;
    onEdit();
    const same = pick?.sid ?? null;
    draw();
    choose(follow === "none" ? null : follow === "same" ? same : startingAt(at));
    return true;
  };

  const textOp = (edit: TextEditCommit): HtmlOp =>
    edit.type === "gx:textEditCommit"
      ? { op: "set_text_node", sid: edit.sid, index: edit.textNodeIndex, text: edit.newText }
      : { op: "set_inner_html", sid: edit.sid, html: releaseLive(edit.html) };
  const styleOps = (): HtmlOp[] => (Object.keys(poked).length ? picked().map((sid) => ({ op: "set_style", sid, styles: poked })) : []);
  const commitStyles = () => {
    window.clearTimeout(timer);
    const ops = styleOps();
    poked = {};
    if (ops.length && write(ops)) report();
  };
  /** 열려 있는 글쓰기와 아직 적지 않은 모양을 글에 적는다. 도구가 일하기 전에 부른다. */
  const settle = () => {
    inspector.finishEdit();
    drain();
    commitStyles();
  };
  const travel = (step: "undo" | "redo") => {
    settle();
    const back = site[step](pickPath());
    if (!back) return;
    onEdit();
    draw();
    choose(site.entryAt(back.path)?.sid ?? null);
  };

  /* ── 도구가 시키는 일 ── */

  const units = () =>
    Array.from(new Set(picked().map((sid) => unitOf(site.map(), sid)?.sid))).filter((sid): sid is number => sid !== undefined);

  const outer = () => {
    settle();
    const parent = entryOf(entryOf(pick?.sid)?.parentSid);
    if (parent && !FRAME_TAGS.test(parent.tag)) choose(parent.sid);
  };
  const beside = (step: -1 | 1) => {
    const entry = entryOf(pick?.sid);
    if (!entry || entry.parentSid === null) return;
    const list = childrenOf(site.map(), entry.parentSid);
    const next = list[list.indexOf(entry) + step];
    if (next) choose(next.sid);
  };
  const move = (step: -1 | 1) => {
    settle();
    const unit = pick && !extras.length && unitOf(site.map(), pick.sid);
    const op = unit && stepOp(site.text(), site.map(), unit, step);
    if (op) change([op]);
  };
  const duplicate = () => {
    settle();
    const sids = units();
    const last = entryOf(sids[sids.length - 1]);
    const clip = elementClip(site.text(), site.map(), sids);
    const html = clip && pasteHtml(site.text(), clip, (own) => own);
    if (last && html) change([{ op: "insert_html", sid: last.sid, position: "after", html: `\n${html}` }]);
  };
  const remove = () => {
    settle();
    const ops = units().map((sid) => removeOp(site.text(), site.map(), entryOf(sid)!));
    if (ops.length) change(ops, "none");
  };

  /** 고른 낱말이 있으면 그 낱말에, 없으면 고른 요소에 모양을 넣는다 */
  const setStyle = (styles: TStyles) => {
    const names = Object.keys(styles);
    if (words && names.every((name) => WORD_STYLES.test(name) && styles[name])) {
      settle();
      const css = names.map((name) => `${name}: ${styles[name]}`).join("; ");
      if (wrap("span", { style: css })) return;
    }
    if (!pick) return;
    picked().forEach((sid) => inspector.previewStyle(sid, styles));
    poked = { ...poked, ...styles };
    window.clearTimeout(timer);
    timer = window.setTimeout(commitStyles, STYLE_COMMIT_MS);
    onEdit();
  };
  const wrap = (tag: string, attrs?: Record<string, string>): boolean =>
    !!words && change([{ op: "wrap_text", sid: words.sid, index: words.textNodeIndex, start: words.start, end: words.end, tag, attrs }]);
  const bold = () => {
    settle();
    const on = Number(pick?.computed.fontWeight) >= 600;
    const target = entryOf(words?.sid ?? pick?.sid);
    if (target && BOLD_TAGS.test(target.tag)) {
      const parent = target.parentSid;
      if (change([{ op: "unwrap", sid: target.sid }], "none")) choose(entryOf(parent) ? parent : null);
    } else if (!wrap("strong")) setStyle({ "font-weight": on ? "400" : "700" });
  };
  const italic = () => {
    settle();
    if (!wrap("em")) setStyle({ "font-style": pick?.computed.fontStyle === "italic" ? "normal" : "italic" });
  };
  const setLink = (url: string) => {
    settle();
    let anchor = entryOf(words?.sid ?? pick?.sid);
    while (anchor && anchor.tag !== "a") anchor = entryOf(anchor.parentSid);
    if (anchor && url) change([{ op: "set_attr", sid: anchor.sid, name: "href", value: url }], "same");
    else if (anchor) change([{ op: "unwrap", sid: anchor.sid }], "none");
    else if (url && !wrap("a", { href: url })) linkWhole(url);
  };
  /** 낱말을 고르지 않았으면 고른 것 전체가 링크가 된다 */
  const linkWhole = (url: string) => {
    const entry = entryOf(pick?.sid);
    if (!entry) return;
    const box = doc.createElement("a");
    box.setAttribute("href", url);
    const [open] = box.outerHTML.split("</a>");
    const inner = pick?.tag === "img" ? entry.range : entry.inner;
    const html = `${open}${site.text().slice(inner[0], inner[1])}</a>`;
    change([pick?.tag === "img" ? { op: "replace_element", sid: entry.sid, html } : { op: "set_inner_html", sid: entry.sid, html }]);
  };

  /** 새 칸(section)은 고른 것이 든 칸 다음에 */
  const addSection = (html: string) => {
    settle();
    const op = pasteOp(site.map(), sectionOf(site.map(), entryOf(pick?.sid)), html);
    if (op) change([op]);
  };
  /** 아무것도 고르지 않았으면 새 칸에 담아 넣는다 */
  const add = (html: string) => {
    settle();
    const entry = entryOf(pick?.sid);
    if (!entry) return addSection(`<section>${html}</section>`);
    const op = placeOp(site.map(), entry, html);
    if (op) change([op]);
  };
  const typeInto = () => {
    if (!pick?.inlineEditable) return;
    frame.focus();
    inspector.beginTextEdit(pick.sid);
  };
  /** 고른 사진이나 사진 자리를 바꾸고, 아니면 새로 넣는다 */
  const setImage = (data: string, alt: string) => {
    settle();
    const image = doc.createElement("img");
    image.setAttribute("src", site.shorten(data));
    image.setAttribute("alt", alt);
    if (pick?.tag === "img") {
      change([{ op: "set_attr", sid: pick.sid, name: "src", value: image.getAttribute("src") }], "same");
    } else if (pick && isPhoto(pick)) {
      change([{ op: "replace_element", sid: pick.sid, html: image.outerHTML }]);
    } else add(image.outerHTML);
  };

  const COMMANDS: Record<InspectorCommand, () => void> = {
    undo: () => travel("undo"),
    redo: () => travel("redo"),
    bold,
    italic,
    delete: remove,
    duplicate,
    moveUp: () => move(-1),
    moveDown: () => move(1),
    parent: outer,
    prev: () => beside(-1),
    next: () => beside(1),
    child: () => {
      const first = pick && childrenOf(site.map(), pick.sid)[0];
      if (first) choose(first.sid);
    },
    escape: () => choose(null),
  };

  const receive = (message: FromInspector) => {
    switch (message.type) {
      case "gx:select":
        if (message.element?.sid !== pick?.sid) commitStyles();
        pick = message.element && entryOf(message.element.sid) ? message.element : null;
        extras = [];
        words = null;
        return report();
      case "gx:multiSelect":
        commitStyles();
        extras = message.sids.filter((sid) => entryOf(sid));
        return report();
      case "gx:rect":
        if (message.sid !== pick?.sid) return undefined;
        pick = { ...pick, rect: message.rect, ...(message.computed && { computed: message.computed }) };
        return report();
      case "gx:textSelect":
        if (message.sid === null && !words) return undefined;
        words = message.sid === null ? null : message;
        return report();
      case "gx:typing":
        return onEdit();
      case "gx:textEditCommit":
        return write([textOp(message)]) ? report() : undefined;
      case "gx:htmlEditCommit": {
        if (!write([textOp(message)])) return undefined;
        const same = pick?.sid ?? null;
        if (screen.renumber(message.sid)) return report();
        draw();
        return choose(same);
      }
      case "gx:resize":
        return setStyle(message.styles);
      case "gx:moveTo": {
        const [entry, over] = [entryOf(message.sid), entryOf(message.ref_sid)];
        const ops = entry && over ? dropOps(site.text(), site.map(), entry, message.position, over) : [];
        if (ops.length) change(ops);
        return undefined;
      }
      case "gx:drag":
        dragging = message.active;
        return report();
      case "gx:keyCommand":
        return COMMANDS[message.command]();
      default:
        return undefined;
    }
  };

  const stopClipboard = siteClipboard(doc, {
    copy: () => {
      settle();
      return elementClip(site.text(), site.map(), units());
    },
    full: site.full,
    remove,
    paste: (clip) => {
      settle();
      const html = pasteHtml(site.text(), clip, cleanPart);
      if (html) add(site.shorten(html));
    },
    choose: (sid) => {
      settle();
      choose(sid);
    },
    onImage,
  });
  report();

  return {
    /** 지금 문서. 글을 치고 있어도 멈추지 않고, 친 데까지 담는다. */
    read: (): string => {
      const typed = inspector.editResult();
      return site.full(site.preview([styleOps(), typed ? [textOp(typed)] : []]));
    },
    settle,
    /** 문서를 통째로 바꾼다(스타일 갈아입히기). 되돌릴 수 있다. */
    rewrite: (html: string) => {
      settle();
      site.replace(html);
      onEdit();
      draw();
      choose(null);
    },
    undo: COMMANDS.undo,
    redo: COMMANDS.redo,
    bold,
    italic,
    setStyle,
    setBlock: (tag: string) => {
      settle();
      if (pick) change([{ op: "set_tag", sid: pick.sid, tag }]);
    },
    setAlt: (alt: string) => {
      settle();
      if (pick) change([{ op: "set_attr", sid: pick.sid, name: "alt", value: alt }], "same");
    },
    setColor: (color: string) => {
      settle();
      const sid = htmlSid();
      if (sid === null || !write([{ op: "set_style", sid, styles: { "--site": color } }])) return;
      inspector.previewStyle(sid, { "--site": color });
      report();
    },
    setLink,
    setImage,
    addSection,
    /** type: 넣은 뒤 바로 글을 친다 */
    add: (html: string, type = false) => {
      add(html);
      if (type) typeInto();
    },
    outer,
    move,
    duplicate,
    remove,
    dispose: () => {
      closed = true;
      window.clearTimeout(timer);
      stopClipboard();
      inspector.dispose();
    },
  };
};

export type TSiteEngine = ReturnType<typeof mountSite>;
