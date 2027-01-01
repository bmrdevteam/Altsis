import { elementClip, pasteHtml } from "./ieum/elementClip";
import { mountInspector } from "./ieum/inspector";
import { ElementFingerprint, FromInspector, InspectorCommand, TextRange } from "./ieum/inspectorProtocol";
import { HtmlOp } from "./ieum/ops";
import { childrenOf, ElementEntry } from "./ieum/parseMap";
import { freeOps, homeStyles } from "./freeMove";
import { siteClipboard } from "./siteClipboard";
import { siteDraw } from "./siteDraw";
import { imageHtml } from "./siteImages";
import { siteFinder } from "./siteFinder";
import { cleanPart } from "./sitePage";
import { PAGE, pageOf, pagesOf, TPageWork, turnPage, workPages } from "./sitePages";
import { TSiteSource } from "./siteSource";
import { isPhoto, pickState, TSiteState, TStyles } from "./siteState";
import { linkOps, textOp } from "./siteTextOps";
import { besideOf, copyOp, dropOps, FRAME_TAGS, placeOp, removeOp, sectionOp, startingAt, stepOp, unitOf, unitsOf } from "./siteTree";

type Options = {
  onEdit: () => void;
  onState: (state: TSiteState) => void;
  /** 붙여 넣거나 끌어다 놓은 그림 */
  onImage: (file: File) => void;
  /** 머리(스타일)까지 달라져 iframe을 새로 그려야 한다 */
  onRedraw: () => void;
  /** 열 때 보일 쪽 */
  page?: string | null;
};

const STYLE_COMMIT_MS = 400;
const WORD_STYLES = /^(?:color|background-color|font-)/;
const BOLD_TAGS = /^(?:strong|b)$/;

/**
 * iframe에 그린 홈페이지와 그 글(siteSource)을 잇는다. 누르고 끌고 글을 치는 일은 검사기(ieum/inspector)가 받고,
 * 여기서는 그 결과를 글에 적은 뒤 화면을 맞춘다. 도구 줄이 시키는 일도 같은 길로 간다. React를 모른다.
 */
export const mountSite = (frame: Window, site: TSiteSource, { onEdit, onState, onImage, onRedraw, page = null }: Options) => {
  const doc = frame.document;
  let pick: ElementFingerprint | null = null;
  let extras: number[] = [];
  let words: TextRange | null = null;
  let dragging = false;
  /** 화면에는 보였지만 아직 글에 적지 않은 모양 */
  let poked: TStyles = {};
  let timer: number | undefined;
  /** 보이는 쪽. 한 쪽뿐인 홈페이지면 null */
  let here = turnPage(doc, page);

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

  const report = () => {
    onState({
      pick: pick && pickState(pick, inspector.elementOf(pick.sid), picked().length),
      words: !!words,
      pages: pagesOf(doc),
      page: here,
      dragging,
      color: doc.documentElement.style.getPropertyValue("--site").trim(),
      canUndo: site.canUndo() || !!inspector.editResult(), // 치고 있는 글도 되돌린다(travel이 먼저 적는다)
      canRedo: site.canRedo(),
    });
  };
  /** 쪽은 고르지 않는다. 지우거나 옮기는 일은 쪽의 도구(sitePages.ts)가 한다. */
  const isPage = (sid: number | null | undefined) => sid != null && !!inspector.elementOf(sid)?.matches(PAGE);
  /** 다른 쪽에 있는 것이면 그 쪽을 펼친다 */
  const unfold = (element: Element | null): boolean => {
    const on = pageOf(element);
    if (!on || on.id === here) return false;
    here = turnPage(doc, on.id);
    return true;
  };
  const choose = (sid: number | null) => {
    if (sid !== null) unfold(inspector.elementOf(sid));
    pick = inspector.select(isPage(sid) ? null : sid);
    extras = [];
    words = null;
    report();
  };

  /* ── 글에 적고 화면을 맞추기 ── */

  const screen = siteDraw(frame, site, inspector);
  const draw = () => {
    if (!screen.draw()) onRedraw();
    here = turnPage(doc, here);
  };

  /** 화면이 이미 그 모양이면 글에만 적는다 */
  const write = (ops: HtmlOp[]): boolean => {
    if (site.run(ops, pickPath()) === null) return false;
    onEdit();
    return true;
  };
  /** 글에 적고(할 수 없는 작업은 null) 다시 그린 뒤, 고친 자리(landed)나 고르던 것(same)을 고른다 */
  const change = (ops: (HtmlOp | null)[], follow: "landed" | "same" | "none" = "landed"): boolean => {
    const at = site.run(ops.filter((op): op is HtmlOp => !!op), pickPath());
    if (at === null) return false;
    onEdit();
    const same = pick?.sid ?? null;
    draw();
    choose(follow === "none" ? null : follow === "same" ? same : startingAt(site.map(), at));
    return true;
  };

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

  const units = () => unitsOf(site.map(), picked());

  const outer = () => {
    settle();
    const parent = entryOf(entryOf(pick?.sid)?.parentSid);
    if (parent && !FRAME_TAGS.test(parent.tag) && !isPage(parent.sid)) choose(parent.sid);
  };
  const beside = (step: -1 | 1) => {
    const next = besideOf(site.map(), entryOf(pick?.sid), step);
    if (next && !isPage(next.sid)) choose(next.sid);
  };
  const move = (step: -1 | 1) => {
    settle();
    const unit = pick && !extras.length && unitOf(site.map(), pick.sid);
    if (unit) change([stepOp(site.text(), site.map(), unit, step)]);
  };
  const duplicate = () => {
    settle();
    change([copyOp(site.text(), site.map(), units())]);
  };
  /** 놓은 자리를 적는다 */
  const free = (sid: number, styles: TStyles) => {
    settle();
    change(freeOps(site.text(), site.map(), sid, styles), "same");
  };
  const remove = () => {
    settle();
    change(units().map((sid) => removeOp(site.text(), site.map(), entryOf(sid)!)), "none");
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
    const target = entryOf(words?.sid ?? pick?.sid);
    if (target && BOLD_TAGS.test(target.tag)) {
      const parent = target.parentSid;
      if (change([{ op: "unwrap", sid: target.sid }], "none")) choose(entryOf(parent) ? parent : null);
    } else if (!wrap("strong")) setStyle({ "font-weight": Number(pick?.computed.fontWeight) >= 600 ? "400" : "700" });
  };
  const italic = () => {
    settle();
    if (!wrap("em")) setStyle({ "font-style": pick?.computed.fontStyle === "italic" ? "normal" : "italic" });
  };
  const setLink = (url: string) => {
    settle();
    const made = linkOps(site, { sid: pick?.sid, tag: pick?.tag, words }, url);
    if (made) change(made.ops, made.follow);
  };

  /** 새 칸(section)은 고른 것이 든 칸 다음에. 보이는 쪽 밖이면 그 쪽의 끝에 */
  const addSection = (html: string) => {
    settle();
    change([sectionOp(site.map(), entryOf(pick?.sid), entryOf(site.sidOf(here)), html)]);
  };
  /** 아무것도 고르지 않았으면 새 칸에 담아 넣는다 */
  const add = (html: string) => {
    settle();
    const entry = entryOf(pick?.sid);
    if (!entry) return addSection(`<section>${html}</section>`);
    change([placeOp(site.map(), entry, html)]);
  };
  const typeInto = () => {
    if (!pick?.inlineEditable) return;
    frame.focus();
    inspector.beginTextEdit(pick.sid);
  };
  /** 고른 사진이나 사진 자리를 바꾸고, 아니면 새로 넣는다 */
  const setImage = (data: string, alt: string) => {
    settle();
    const src = site.shorten(data);
    const html = imageHtml(src, alt);
    if (pick?.tag === "img") change([{ op: "set_attr", sid: pick.sid, name: "src", value: src }], "same");
    else if (pick && isPhoto(pick)) change([{ op: "replace_element", sid: pick.sid, html }]);
    else add(html);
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
    child: () => pick && choose((childrenOf(site.map(), pick.sid)[0] ?? pick).sid),
    escape: () => choose(null),
  };

  const receive = (message: FromInspector) => {
    switch (message.type) {
      case "gx:select":
        if (message.element?.sid !== pick?.sid) commitStyles();
        pick = message.element && entryOf(message.element.sid) && !isPage(message.element.sid) ? message.element : null;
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
        onEdit();
        return site.canUndo() ? undefined : report();
      case "gx:textEditCommit":
        return write([textOp(message)]) ? report() : undefined;
      case "gx:htmlEditCommit": {
        if (!write([textOp(message)])) return undefined;
        if (screen.renumber(message.sid)) return report();
        const same = pick?.sid ?? null;
        draw();
        return choose(same);
      }
      case "gx:resize":
        return setStyle(message.styles);
      case "gx:free":
        return free(message.sid, message.styles);
      case "gx:moveTo":
        return void change(dropOps(site.text(), site.map(), entryOf(message.sid), message.position, entryOf(message.ref_sid)));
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
  const turn = (id: string | null) => {
    settle();
    here = turnPage(doc, id);
    frame.scrollTo(0, 0);
    choose(null);
  };
  /** 문서를 통째로 바꾼다. 되돌릴 수 있다. */
  const rewrite = (html: string) => {
    settle();
    site.replace(html);
    onEdit();
    draw();
    choose(null);
  };
  report();

  return {
    /** 지금 문서. 글을 치고 있어도 멈추지 않고, 친 데까지 담는다. */
    read: (): string => {
      const typed = inspector.editResult();
      return site.full(site.preview([styleOps(), typed ? [textOp(typed)] : []]));
    },
    settle,
    rewrite,
    turn,
    /** 쪽을 더하고 옮기고 뺀다 */
    editPages: (work: TPageWork) => {
      settle();
      const { html, id } = workPages(site.text(), work);
      rewrite(html);
      turn(id ?? here);
    },
    finder: siteFinder({
      frame,
      site,
      settle,
      reach: (element) => void (unfold(element) && choose(null)),
      replace: (ops) => change(ops, "none"),
    }),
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
      const sid = site.map().elements.find((entry) => entry.tag === "html")?.sid;
      if (sid === undefined || !write([{ op: "set_style", sid, styles: { "--site": color } }])) return;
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
    /** 끌어 옮긴 것을 제자리로 */
    goHome: () => pick && free(pick.sid, homeStyles(inspector.elementOf(pick.sid))),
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
