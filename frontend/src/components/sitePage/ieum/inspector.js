/**
 * The page inspector of ieumoffice (apps/html/src/renderer/preview/inspector.js), see NOTICE.
 * Changed for Altsis: it is called with the frame's window instead of being injected as a script
 * (page scripts never run here), and the slide, paper, pan, zoom, formula, find and AI parts are left out.
 *
 * It never mutates the document except for its own overlay nodes (marked data-gx-inspector), live
 * style previews and a temporary contenteditable during text edits. A single click on rendered text
 * starts one with the caret at the click, like PowerPoint. Every change goes out through `post`; the
 * host writes it to the source.
 */
export function mountInspector(window, post) {
  const { document } = window;
  const SID = "data-gx-sid";
  const MARK = "data-gx-inspector";
  /** what `dispose` takes back */
  const undo = [];
  const on = (target, name, listener, options) => {
    target.addEventListener(name, listener, options);
    undo.push(() => target.removeEventListener(name, listener, options));
  };
  const TEXT_TAGS = new Set(
    "p h1 h2 h3 h4 h5 h6 li td th span a blockquote figcaption label button dt dd caption summary legend em strong b i u s small code cite q time div section article header footer nav aside main pre".split(
      " ",
    ),
  );
  const ATOMIC = new Set("svg canvas iframe video audio object embed math".split(" "));
  /** phrasing children a text element may carry and still edit inline as one run of rich text */
  const INLINE_TAGS = new Set(
    "a abbr b bdi bdo br cite code data del dfn em i ins kbd mark q s samp small span strong sub sup time u var wbr".split(" "),
  );

  let selected = null;
  let extras = [];
  let extraBoxes = [];
  let editing = null;
  let resizing = null;
  let drag = null;
  /** horizontal slide of a replaced element (image / video): live margin-left, committed as styles */
  let slide = null;
  let pressed = null;
  let swallowClick = false;
  let composing = false;
  let compEnter = false;
  /** where a click at this point would put the caret, as a collapsed range */
  const caretAt = (x, y) => {
    if (document.caretRangeFromPoint) return document.caretRangeFromPoint(x, y);
    const at = document.caretPositionFromPoint && document.caretPositionFromPoint(x, y);
    if (!at) return null;
    const range = document.createRange();
    range.setStart(at.offsetNode, at.offset);
    return range;
  };
  const isFieldTarget = (t) => !!(t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable));

  const CHROME_CSS = `
    [${MARK}-overlay] { position: fixed; pointer-events: none; z-index: 2147483646; box-sizing: border-box; border-radius: 2px; transition: none; }
    [${MARK}-overlay="hover"] { outline: 1.5px dashed #0f7fff; outline-offset: -1px; }
    [${MARK}-overlay="select"] { outline: 2px solid #0f7fff; outline-offset: -1px; background: rgba(15,127,255,0.05); }
    [${MARK}-editing] { outline: 2px solid #2563eb !important; outline-offset: -1px; }
    [${MARK}-handle] { position: fixed; z-index: 2147483647; width: 9px; height: 9px; box-sizing: border-box; border: 1.5px solid #0f7fff; border-radius: 2px; background: #fff; pointer-events: auto; }
    [${MARK}-handle="n"], [${MARK}-handle="s"] { cursor: ns-resize; }
    [${MARK}-handle="e"], [${MARK}-handle="w"] { cursor: ew-resize; }
    [${MARK}-handle="ne"], [${MARK}-handle="sw"] { cursor: nesw-resize; }
    [${MARK}-handle="nw"], [${MARK}-handle="se"] { cursor: nwse-resize; }
    [${MARK}-grip] { position: fixed; z-index: 2147483647; width: 12px; height: 22px; box-sizing: border-box; border-radius: 4px; background: #0f7fff; color: #fff; font: 700 10px/22px -apple-system, system-ui, sans-serif; letter-spacing: -1px; text-align: center; cursor: grab; pointer-events: auto; box-shadow: 0 1px 3px rgba(0,0,0,0.3); }
    [${MARK}-drop] { position: fixed; z-index: 2147483647; pointer-events: none; background: #0f7fff; border-radius: 2px; box-shadow: 0 0 0 1px #fff; }
    [${MARK}-dragsrc] { opacity: 0.4 !important; }
    [${MARK}-band] { position: fixed; z-index: 2147483647; pointer-events: none; box-sizing: border-box; border: 1px solid #0f7fff; background: rgba(15,127,255,0.08); }
    html[${MARK}-banding], html[${MARK}-banding] * { user-select: none !important; cursor: crosshair !important; }
    html[${MARK}-dragging], html[${MARK}-dragging] * { cursor: grabbing !important; user-select: none !important; }
    [${MARK}-hover-cursor="text"] { cursor: text !important; }
    [${MARK}-hover-cursor="move"] { cursor: move !important; }
    html[${MARK}-resizing], html[${MARK}-resizing] * { user-select: none !important; }
    html[${MARK}-sliding], html[${MARK}-sliding] * { cursor: move !important; user-select: none !important; }
  `;
  const style = document.createElement("style");
  style.setAttribute(MARK, "");
  style.textContent = CHROME_CSS;
  document.documentElement.appendChild(style);

  const overlay = (kind) => {
    const el = document.createElement("div");
    el.setAttribute(MARK, "");
    el.setAttribute(`${MARK}-overlay`, kind);
    el.style.display = "none";
    document.documentElement.appendChild(el);
    return el;
  };
  const hoverBox = overlay("hover");
  const selectBox = overlay("select");
  const HANDLE_DIRS = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
  const handles = HANDLE_DIRS.map((dir) => {
    const h = document.createElement("div");
    h.setAttribute(MARK, "");
    h.setAttribute(`${MARK}-handle`, dir);
    h.style.display = "none";
    document.documentElement.appendChild(h);
    return { dir, el: h };
  });
  const grip = document.createElement("div");
  grip.setAttribute(MARK, "");
  grip.setAttribute(`${MARK}-grip`, "");
  grip.textContent = "\u22ee\u22ee";
  grip.style.display = "none";
  document.documentElement.appendChild(grip);
  const dropBar = document.createElement("div");
  dropBar.setAttribute(MARK, "");
  dropBar.setAttribute(`${MARK}-drop`, "");
  dropBar.style.display = "none";
  document.documentElement.appendChild(dropBar);

  const applyBoxRect = (box, el, r) => {
    if (!el || !r) {
      box.style.display = "none";
      return;
    }
    box.style.display = "block";
    box.style.left = `${r.left}px`;
    box.style.top = `${r.top}px`;
    box.style.width = `${Math.max(r.width, 2)}px`;
    box.style.height = `${Math.max(r.height, 2)}px`;
  };
  const rectFor = (el) => (el && el.isConnected ? el.getBoundingClientRect() : null);
  const place = (box, el) => applyBoxRect(box, el, rectFor(el));
  const isOwn = (el) => !!(el && el.closest && el.closest(`[${MARK}]`));
  const sidOf = (el) => {
    const v = el && el.getAttribute && el.getAttribute(SID);
    return v ? Number(v) : null;
  };
  /** nearest selectable target: atomic subtrees select as a whole, own overlays never */
  const targetOf = (node) => {
    let el = node && node.nodeType === 3 ? node.parentElement : node;
    if (!el || isOwn(el)) return null;
    for (let cur = el; cur && cur !== document.documentElement; cur = cur.parentElement) {
      if (ATOMIC.has(cur.tagName.toLowerCase())) el = cur;
    }
    if (el === document.documentElement || el === document.body) return null;
    return el;
  };
  const rectOf = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left, y: r.top, width: r.width, height: r.height };
  };
  const px = (v) => (v && v.endsWith("px") ? String(Math.round(parseFloat(v) * 10) / 10) : v);
  const toHex = (rgb) => {
    const m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/.exec(rgb || "");
    if (!m) return "";
    if (m[4] !== undefined && Number(m[4]) === 0) return "";
    const h = (n) => Number(n).toString(16).padStart(2, "0");
    return `#${h(m[1])}${h(m[2])}${h(m[3])}`;
  };
  /** effective styles the floating toolbar / style panel start from */
  const snapshot = (el) => {
    const c = window.getComputedStyle(el);
    return {
      color: toHex(c.color),
      fontSize: px(c.fontSize),
      fontWeight: c.fontWeight,
      fontStyle: c.fontStyle,
      textAlign: c.textAlign,
      background: toHex(c.backgroundColor),
      backgroundImage: c.backgroundImage,
      width: px(c.width),
      height: px(c.height),
      borderRadius: px(c.borderTopLeftRadius),
      padding: px(c.paddingTop),
      opacity: c.opacity,
      transform: el.style.transform,
      marginLeft: el.style.marginLeft,
      marginRight: el.style.marginRight,
      objectFit: c.objectFit,
      ...(el.tagName === "IMG"
        ? {
            image: {
              src: el.getAttribute("src") || "",
              alt: el.getAttribute("alt") || "",
              naturalWidth: el.naturalWidth,
              naturalHeight: el.naturalHeight,
            },
          }
        : {}),
    };
  };
  const fingerprint = (el) => ({
    sid: sidOf(el),
    tag: el.tagName.toLowerCase(),
    className: el.getAttribute("class") || "",
    rect: rectOf(el),
    computed: snapshot(el),
    inlineEditable: editMode(el) !== null,
  });
  let rectQueued = false;
  let rectGeometryOnly = true;
  /** the host draws the floating toolbar from this; sent after every scroll / resize / live style poke */
  const postRect = (geometryOnly = false) => {
    if (!geometryOnly) rectGeometryOnly = false;
    if (rectQueued) return;
    rectQueued = true;
    window.requestAnimationFrame(() => {
      rectQueued = false;
      const geomOnly = rectGeometryOnly;
      rectGeometryOnly = true;
      const sid = selected && selected.isConnected ? sidOf(selected) : null;
      if (sid === null) return;
      if (geomOnly) {
        post({
          type: "gx:rect",
          sid,
          rect: rectOf(selected),
        });
        return;
      }
      post({
        type: "gx:rect",
        sid,
        rect: rectOf(selected),
        computed: snapshot(selected),
        inlineEditable: editMode(selected) !== null,
      });
    });
  };
  // the hover box is fixed-position: without re-hit-testing under the pointer it stays put while the page scrolls under it
  let pointer = null;
  /** pointer feedback like PowerPoint/WPS: an I-beam over editable text (a click there places the
   * caret), the move cursor over the rest of the selected element (a press there drags it) */
  let cursorEl = null;
  let cursorKind = null;
  const setCursor = (kind, target = hovered) => {
    const nextEl = kind && target && target.isConnected ? target : null;
    const nextKind = nextEl ? kind : null;
    if (nextEl === cursorEl && nextKind === cursorKind) return;
    if (cursorEl && cursorEl.isConnected) cursorEl.removeAttribute(`${MARK}-hover-cursor`);
    cursorEl = nextEl;
    cursorKind = nextKind;
    if (cursorEl && cursorKind) cursorEl.setAttribute(`${MARK}-hover-cursor`, cursorKind);
  };
  const cursorFor = (el, x, y) => {
    if (!el) return null;
    if (editMode(el) && onWords(el, x, y)) return "text";
    return el === selected && sidOf(el) !== null ? "move" : null;
  };
  let hovered = null;
  const reportHover = (el) => {
    if (el === hovered) return;
    hovered = el;
    post({ type: "gx:hover", sid: el ? sidOf(el) : null });
  };
  const hover = (el) => {
    place(hoverBox, el);
    reportHover(el);
  };
  const hitTargetUnderPointer = () => {
    if (!pointer || editing || drag || resizing || slide) return null;
    return targetOf(document.elementFromPoint(pointer.x, pointer.y));
  };
  const NO_RESIZE = new Set("tr tbody thead tfoot colgroup col li option".split(" "));
  /** replaced elements take width / height (and slide sideways) whatever their display */
  const REPLACED = new Set(["img", "video", "iframe", "canvas", "svg"]);
  /** sized boxes only: inline text and table rows ignore width / height */
  const resizable = (el) => {
    if (!el || !el.isConnected || sidOf(el) === null || el === document.body) return false;
    const tag = el.tagName.toLowerCase();
    if (NO_RESIZE.has(tag)) return false;
    if (REPLACED.has(tag)) return true;
    const d = window.getComputedStyle(el).display;
    return d !== "inline" && d !== "contents" && d !== "none";
  };
  const applyHandlesRect = (show, r) => {
    if (!show || !r) {
      for (const { el: h } of handles) h.style.display = "none";
      return;
    }
    const xs = { w: r.left, e: r.right, n: r.left + r.width / 2, s: r.left + r.width / 2 };
    const ys = { n: r.top, s: r.bottom, e: r.top + r.height / 2, w: r.top + r.height / 2 };
    for (const { dir, el: h } of handles) {
      // a mid-edge handle on a tiny side would sit on top of the corner handles
      const tinySide = dir === "n" || dir === "s" ? r.width < 30 : r.height < 14;
      if (dir.length === 1 && tinySide) {
        h.style.display = "none";
        continue;
      }
      const x = dir.includes("w") ? xs.w : dir.includes("e") ? xs.e : xs.n;
      const y = dir.includes("n") ? ys.n : dir.includes("s") ? ys.s : ys.e;
      h.style.display = "block";
      h.style.left = `${x - 4.5}px`;
      h.style.top = `${y - 4.5}px`;
    }
  };
  /** drag grip beside the left edge; below the box when the element hugs the viewport edge, inside as a last resort.
   * Replaced elements (images / video) have no text to protect: their whole body drags, so they carry no grip. */
  const shouldShowGrip = (el) =>
    Boolean(
      !editing &&
      !drag &&
      !slide &&
      el &&
      el.isConnected &&
      sidOf(el) !== null &&
      el !== document.body &&
      !REPLACED.has(el.tagName.toLowerCase()),
    );
  const applyGripRect = (show, r) => {
    if (!show || !r) {
      grip.style.display = "none";
      return;
    }
    grip.style.display = "block";
    if (r.left >= 16) {
      grip.style.left = `${r.left - 15}px`;
      grip.style.top = `${Math.max(0, r.top + r.height / 2 - 11)}px`;
    } else if (r.bottom + 26 <= window.innerHeight) {
      grip.style.left = `${Math.max(0, r.left)}px`;
      grip.style.top = `${r.bottom + 3}px`;
    } else {
      grip.style.left = `${r.left + 3}px`;
      grip.style.top = `${Math.max(0, r.top + 3)}px`;
    }
  };
  const refresh = (geometryOnly = false) => {
    // Read phase: gather all layout metrics before mutating any overlay styles
    const hoverTarget = hitTargetUnderPointer();
    const hoverRect = hoverTarget && hoverTarget.isConnected ? hoverTarget.getBoundingClientRect() : null;
    const selConnected = !!(selected && selected.isConnected);
    const selRect = selConnected ? selected.getBoundingClientRect() : null;
    const showHandles = extras.length === 0 && selConnected && !editing && !drag && resizable(selected);
    const showGrip = extras.length === 0 && selConnected && shouldShowGrip(selected);
    const extraRects = extras.map(rectFor);

    // Write phase: apply all overlay updates together without interleaving layout reads
    applyBoxRect(hoverBox, hoverTarget, hoverRect);
    reportHover(hoverTarget);
    applyBoxRect(selectBox, selConnected ? selected : null, selRect);
    applyHandlesRect(showHandles, selRect);
    applyGripRect(showGrip, selRect);
    extraRects.forEach((r, i) => applyBoxRect(extraBoxes[i], extras[i], r));
    if (selected) postRect(geometryOnly);
  };

  /** elements selected alongside `selected` (shift / ctrl+click); the host applies delete,
   * duplicate, style edits and AI requests to the whole selection */
  const setExtras = (list, notify) => {
    extras = list;
    while (extraBoxes.length > extras.length) extraBoxes.pop().remove();
    while (extraBoxes.length < extras.length) extraBoxes.push(overlay("select"));
    refresh();
    if (notify) post({ type: "gx:multiSelect", sids: extras.map(sidOf) });
  };
  const select = (el, notify) => {
    if (editing && el !== editing.el) finishEdit();
    selected = el;
    // selecting one element starts over: the host drops its extras on the same message
    if (extras.length) setExtras([], false);
    refresh();
    if (notify) {
      if (!el) post({ type: "gx:select", element: null, dynamic: false });
      else post({ type: "gx:select", element: fingerprint(el), dynamic: sidOf(el) === null });
    }
  };
  let sidCache = null;
  const buildSidCache = () => {
    const map = new Map();
    for (const el of document.querySelectorAll(`[${SID}]`)) {
      const id = sidOf(el);
      if (id !== null && !map.has(id)) map.set(id, el);
    }
    return map;
  };
  const bySid = (sid) => {
    if (!sidCache) sidCache = buildSidCache();
    const cached = sidCache.get(sid);
    if (cached && cached.isConnected && cached.getAttribute(SID) === String(sid)) return cached;
    const fresh = document.querySelector(`[${SID}="${sid}"]`);
    if (fresh) sidCache.set(sid, fresh);
    return fresh;
  };
  let observer = null;
  if (typeof window.MutationObserver === "function") {
    const isInspectorNode = (node) => !!(node && node.nodeType === 1 && node.hasAttribute(MARK));
    observer = new window.MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === "attributes") {
          if (!isInspectorNode(m.target)) {
            sidCache = null;
            return;
          }
        } else {
          for (const n of m.addedNodes) {
            if (!isInspectorNode(n)) {
              sidCache = null;
              return;
            }
          }
          for (const n of m.removedNodes) {
            if (!isInspectorNode(n)) {
              sidCache = null;
              return;
            }
          }
        }
      }
    });
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [SID],
    });
  }
  /** shift / ctrl+click: add the element to the selection, or take it out again */
  const toggleSelect = (el) => {
    if (sidOf(el) === null) return;
    // a shift+click would also stretch the native text selection up to the click
    const native = window.getSelection();
    if (native) native.removeAllRanges();
    if (!selected || sidOf(selected) === null) {
      select(el, true);
      return;
    }
    const all = [selected, ...extras];
    const next = all.includes(el)
      ? all.filter((x) => x !== el)
      : // an element and something inside it are never selected together (one edit would
        // swallow the other): the click wins over what contains it or sits inside it
        [...all.filter((x) => !x.contains(el) && !el.contains(x)), el];
    if (!next.length) {
      select(null, true);
      return;
    }
    const [first, ...rest] = next;
    if (first !== selected) select(first, true);
    setExtras(rest, true);
  };

  // ---- inline text editing (one element at a time) ----
  const textNodeIndex = (el, node) => {
    let i = 0;
    for (const child of el.childNodes) {
      if (child.nodeType === 3) {
        if (child === node) return i;
        i++;
      }
    }
    return -1;
  };
  const directTextNodes = (el) => Array.from(el.childNodes).filter((n) => n.nodeType === 3 && n.textContent.trim());
  const hasVisibleText = (el) => {
    const walker = document.createTreeWalker(el, window.NodeFilter ? window.NodeFilter.SHOW_TEXT : 4);
    let node;
    while ((node = walker.nextNode())) {
      if (node.nodeValue && node.nodeValue.trim()) return true;
    }
    return false;
  };
  /** a text element with nothing in it yet (an emptied line, a blank table cell): it still takes typing */
  const isEmptyText = (el) =>
    /^(P|H[1-6]|LI|TD|TH|DT|DD|CAPTION|FIGCAPTION|BLOCKQUOTE|A|BUTTON)$/.test(el.tagName) &&
    Array.from(el.children).every((c) => c.tagName === "BR");
  /** how the element's text edits inline: 'text' = one direct text node and no child elements
   * (committed as set_text_node, the smallest source diff); 'html' = text mixed with phrasing
   * children like <strong> / <a> / <br> (committed as the whole inner HTML); null = not inline
   * editable (no text, or block children next to several runs: those edits go through AI or source) */
  const editMode = (el) => {
    if (!el || sidOf(el) === null || !TEXT_TAGS.has(el.tagName.toLowerCase())) return null;
    if (!hasVisibleText(el)) return isEmptyText(el) ? "html" : null;
    const children = Array.from(el.children);
    if (children.length && children.every((c) => INLINE_TAGS.has(c.tagName.toLowerCase()))) return "html";
    // no children, or block children (an <li> with a nested list): its single direct run still edits on its own
    return directTextNodes(el).length === 1 ? "text" : null;
  };
  /** a copy of the element with the preview's own data-gx-sid markers stripped */
  const sourceClone = (el) => {
    const clone = el.cloneNode(true);
    clone.removeAttribute(`${MARK}-hover-cursor`);
    for (const n of clone.querySelectorAll(`[${SID}], [${MARK}-hover-cursor]`)) {
      n.removeAttribute(SID);
      n.removeAttribute(`${MARK}-hover-cursor`);
    }
    return clone;
  };
  /** inner HTML as the source would carry it: the preview's own data-gx-sid markers stripped */
  const innerSource = (el) => sourceClone(el).innerHTML;
  /** how many <br> end the content (empty text nodes between them do not count) */
  const trailingBreaks = (root) => {
    let n = 0;
    let cur = root.lastChild;
    while (cur) {
      if (cur.nodeType === 3 && cur.textContent === "") {
        cur = cur.previousSibling;
        continue;
      }
      if (cur.nodeType === 1 && cur.tagName === "BR") {
        n++;
        cur = cur.previousSibling;
        continue;
      }
      break;
    }
    return n;
  };
  /** the edited element's HTML without the trailing filler <br> the browser keeps for the caret */
  const committedInnerSource = (el, before) => {
    const clone = sourceClone(el);
    let beforeBreaks;
    try {
      const t = document.createElement("template");
      t.innerHTML = before || "";
      beforeBreaks = trailingBreaks(t.content);
    } catch {
      beforeBreaks = 0;
    }
    const afterBreaks = trailingBreaks(clone);
    // one trailing <br> next to another is the browser's caret filler, not typed content
    if (afterBreaks >= 2 && afterBreaks > beforeBreaks) {
      let last = clone.lastChild;
      while (last && last.nodeType === 3 && last.textContent === "") last = last.previousSibling;
      if (last) last.remove();
    }
    return clone.innerHTML;
  };
  /** the current native selection, when it lies entirely inside `el` */
  const selectionIn = (el) => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    const r = sel.getRangeAt(0);
    return el.contains(r.startContainer) && el.contains(r.endContainer) ? r : null;
  };
  /** the element's own text, without the whitespace between its block children */
  const runText = (el) =>
    el.children.length
      ? directTextNodes(el)
          .map((n) => n.textContent)
          .join("")
      : el.textContent;
  /** `at` = the click that started the edit: the caret lands there, like PowerPoint (a drag-selected
   * range made before the edit is kept). Without a point the whole run is selected (toolbar / host entry). */
  const beginEdit = (el, at) => {
    if (!el || editing) return;
    const mode = editMode(el);
    if (!mode) return;
    setCursor(null);
    // read the pre-edit selection before focus() can move it
    const kept = at ? selectionIn(el) : null;
    const node = mode === "text" ? directTextNodes(el)[0] : null;
    editing = {
      el,
      mode,
      index: node ? textNodeIndex(el, node) : -1,
      before: node ? runText(el) : innerSource(el),
      rawBefore: el.innerHTML,
      // a text-mode element with child elements holds block children (e.g. <li> with a list):
      // a line break stays a space there, never a <br> next to blocks
      blockChildren: mode === "text" && el.children.length > 0,
      // read before contenteditable is set: the browser may force its own white-space on it
      whiteSpace: window.getComputedStyle(el).whiteSpace,
    };
    el.setAttribute(`${MARK}-editing`, "");
    // not plaintext-only: Chromium forces white-space: pre-wrap on it (past any stylesheet),
    // surfacing the source's newlines and indentation; plain text is enforced in beforeinput
    el.setAttribute("contenteditable", "true");
    el.focus();
    let range = null;
    if (kept && !kept.collapsed) range = kept;
    else if (at) {
      const caret = caretAt(at.x, at.y);
      if (caret && el.contains(caret.startContainer)) range = caret;
    }
    if (!range) {
      range = document.createRange();
      range.selectNodeContents(node || el);
    }
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    // the host cleared its text selection on gx:select; re-adding an unchanged range fires no selectionchange
    if (!range.collapsed) postTextSelection();
    // the handles and the grip step aside while text is typed
    refresh();
  };
  /** what the open text edit would commit as it stands; null when nothing changed */
  const editResult = () => {
    if (!editing) return null;
    const { el, mode, index, before, blockChildren } = editing;
    // a run that gained a <br> is rich text now: it goes out as the whole inner HTML
    const converted = mode === "text" && !blockChildren && el.children.length > 0;
    if (mode === "html" || converted) {
      const html = committedInnerSource(el, converted ? "" : before);
      const changed = converted || innerSource(el) !== before;
      return changed && html !== before ? { type: "gx:htmlEditCommit", sid: sidOf(el), html } : null;
    }
    const after = runText(el);
    return after !== before ? { type: "gx:textEditCommit", sid: sidOf(el), textNodeIndex: index, newText: after } : null;
  };
  const finishEdit = () => {
    if (!editing) return;
    const result = editResult();
    const { el, rawBefore } = editing;
    editing = null;
    compEnter = false;
    el.removeAttribute("contenteditable");
    el.removeAttribute(`${MARK}-editing`);
    if (result) {
      post(result);
      // typing splits text nodes; the source has them as one
      el.normalize();
      // a range still selected in the run goes out again so bold / italic right after typing wrap it
      postTextSelection();
    } else if (el.innerHTML !== rawBefore) {
      // only the caret's filler changed (an unchanged run is left alone: rewriting it would collapse the selection)
      el.innerHTML = rawBefore;
    }
    refresh();
  };

  // ---- layout px helpers: a scaled (transform / zoom) ancestor makes screen px differ from layout px ----
  const numPx = (v) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : 0;
  };
  /** the element or an ancestor is rotated / skewed: its bounding rect is no scale measure */
  const hasRotation = (el) => {
    for (let cur = el; cur && cur.nodeType === 1; cur = cur.parentElement) {
      const t = window.getComputedStyle(cur).transform;
      if (t && t !== "none") {
        if (/^matrix\(/.test(t)) {
          const n = t.slice(7, -1).split(",").map(Number);
          if (n.length === 6 && (Math.abs(n[1]) > 1e-4 || Math.abs(n[2]) > 1e-4)) return true;
        } else if (/^matrix3d\(/.test(t)) {
          const n = t.slice(9, -1).split(",").map(Number);
          if (n.length === 16 && [1, 2, 4, 6, 8, 9].some((i) => Math.abs(n[i]) > 1e-4)) return true;
        } else if (/(rotate[XYZ3]?|skew[XYZ]?)\(/.test(t)) {
          // a non-browser computed style keeps the function string as written
          return true;
        }
      }
      if (cur === document.documentElement) break;
    }
    return false;
  };
  /** screen px per layout px at el: 1 when unscaled, unlaid or rotated; 0 and rotation are guarded */
  const screenScale = (el) => {
    if (!el || !el.isConnected) return 1;
    const cs = window.getComputedStyle(el);
    // svg has no offsetWidth: its computed css size is the layout size
    const w = el.offsetWidth || numPx(cs.width);
    const h = el.offsetHeight || numPx(cs.height);
    const r = el.getBoundingClientRect();
    if (!(w > 0) || !(h > 0) || !(r.width > 0) || !(r.height > 0)) return 1;
    const sx = r.width / w;
    const sy = r.height / h;
    if (!Number.isFinite(sx) || !Number.isFinite(sy) || sx <= 0 || sy <= 0) return 1;
    if (Math.abs(sx - sy) > 0.02 * Math.max(sx, sy)) return 1;
    if (hasRotation(el)) return 1;
    return sx;
  };
  /** the element's own layout box in layout px (border box for HTML, computed size for svg) */
  const layoutBox = (el) => {
    const cs = window.getComputedStyle(el);
    const svg = el.tagName.toLowerCase() === "svg";
    let width = el.offsetWidth;
    let height = el.offsetHeight;
    if (svg || !(width > 0)) {
      const v = parseFloat(cs.width);
      if (Number.isFinite(v) && v > 0) width = v;
    }
    if (svg || !(height > 0)) {
      const v = parseFloat(cs.height);
      if (Number.isFinite(v) && v > 0) height = v;
    }
    if (!(width > 0) || !(height > 0)) {
      const r = el.getBoundingClientRect();
      const s = screenScale(el);
      if (!(width > 0)) width = r.width / s;
      if (!(height > 0)) height = r.height / s;
    }
    return { width: width || 0, height: height || 0 };
  };
  /** inline width / height that give el a border box of width x height layout px (honours box-sizing) */
  const boxStyleSize = (el, width, height) => {
    const cs = window.getComputedStyle(el);
    if (el.tagName.toLowerCase() === "svg" || cs.boxSizing === "border-box") return { width, height };
    return {
      width: width - numPx(cs.paddingLeft) - numPx(cs.paddingRight) - numPx(cs.borderLeftWidth) - numPx(cs.borderRightWidth),
      height: height - numPx(cs.paddingTop) - numPx(cs.paddingBottom) - numPx(cs.borderTopWidth) - numPx(cs.borderBottomWidth),
    };
  };

  // ---- resize handles: live inline width / height, committed by the host as one set_style ----
  const KEEP_RATIO = new Set("IMG VIDEO IFRAME CANVAS SVG PICTURE".split(" "));
  for (const { dir, el: h } of handles) {
    on(h, "pointerdown", (e) => {
      if (!selected || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      const box = layoutBox(selected);
      resizing = {
        dir,
        el: selected,
        x: e.clientX,
        y: e.clientY,
        w: box.width,
        h: box.height,
        scale: screenScale(selected),
        ratio: KEEP_RATIO.has(selected.tagName) && box.height > 0 ? box.width / box.height : null,
        moved: false,
        before: { width: selected.style.width, height: selected.style.height },
      };
      if (h.setPointerCapture) h.setPointerCapture(e.pointerId);
      document.documentElement.setAttribute(`${MARK}-resizing`, "");
      post({ type: "gx:drag", active: true });
    });
    on(h, "pointermove", (e) => {
      if (!resizing || resizing.dir !== dir) return;
      const { el, x, y, w, ratio, scale } = resizing;
      const sx = dir.includes("e") ? 1 : dir.includes("w") ? -1 : 0;
      const sy = dir.includes("s") ? 1 : dir.includes("n") ? -1 : 0;
      // pointer travel is screen px: take it back to the element's own layout px
      const dx = (e.clientX - x) / (scale || 1);
      const dy = (e.clientY - y) / (scale || 1);
      let nw = Math.max(8, w + sx * dx);
      let nh = Math.max(8, resizing.h + sy * dy);
      if (ratio && sx && sy) nh = nw / ratio;
      resizing.moved = true;
      const box = boxStyleSize(el, Math.max(0, nw), Math.max(0, nh));
      if (sx) el.style.width = `${Math.max(0, Math.round(box.width))}px`;
      if (sy || (ratio && sx)) el.style.height = `${Math.max(0, Math.round(box.height))}px`;
      refresh();
    });
    const finish = (e) => {
      if (!resizing || resizing.dir !== dir) return;
      const { el, moved, before } = resizing;
      resizing = null;
      document.documentElement.removeAttribute(`${MARK}-resizing`);
      if (h.hasPointerCapture && h.hasPointerCapture(e.pointerId)) h.releasePointerCapture(e.pointerId);
      const styles = {};
      if (el.style.width !== before.width) styles.width = el.style.width;
      if (el.style.height !== before.height) styles.height = el.style.height;
      if (moved && Object.keys(styles).length) post({ type: "gx:resize", sid: sidOf(el), styles });
      post({ type: "gx:drag", active: false });
      refresh();
    };
    on(h, "pointerup", finish);
    on(h, "pointercancel", finish);
  }

  // ---- drag the selected element to a new place in the flow (dropped before / after another element) ----
  const DRAG_START_PX = 5;
  // a block between two <li>s or <td>s is parsed out of its list / table: such parts only pair with
  // their own kind, anything else lands next to the whole list / table
  const PARTS = new Set("li dt dd tr td th thead tbody tfoot caption colgroup col option optgroup".split(" "));
  const tagOf = (el) => el.tagName.toLowerCase();
  const dropTargetAt = (x, y) => {
    if (!drag) return null;
    const dragTag = tagOf(drag.el);
    for (const cand of document.elementsFromPoint(x, y)) {
      if (isOwn(cand) || cand === document.body || cand === document.documentElement) continue;
      if (drag.el === cand || drag.el.contains(cand)) continue;
      let el = targetOf(cand);
      if (!el) continue;
      if (PARTS.has(dragTag)) {
        if (tagOf(el) !== dragTag) continue;
      } else {
        while (PARTS.has(tagOf(el)) && el.parentElement && el.parentElement !== document.body) {
          el = el.parentElement;
        }
        if (PARTS.has(tagOf(el))) continue;
      }
      if (sidOf(el) === null || el.parentElement === document.documentElement) continue;
      if (drag.el === el || drag.el.contains(el)) continue;
      const r = el.getBoundingClientRect();
      const ps = window.getComputedStyle(el.parentElement);
      const d = window.getComputedStyle(el).display;
      // side-by-side children (flex rows, grids, inline boxes) split left / right instead of top / bottom
      const horizontal =
        (ps.display.includes("flex") && !ps.flexDirection.startsWith("column")) ||
        ps.display.includes("grid") ||
        d.startsWith("inline") ||
        d === "table-cell";
      const position = horizontal ? (x < r.left + r.width / 2 ? "before" : "after") : y < r.top + r.height / 2 ? "before" : "after";
      return { el, position, horizontal, rect: r };
    }
    return null;
  };
  const showDrop = (target) => {
    if (!target) {
      dropBar.style.display = "none";
      return;
    }
    const { rect: r, position, horizontal } = target;
    dropBar.style.display = "block";
    if (horizontal) {
      dropBar.style.left = `${(position === "before" ? r.left : r.right) - 1.5}px`;
      dropBar.style.top = `${r.top}px`;
      dropBar.style.width = "3px";
      dropBar.style.height = `${Math.max(r.height, 4)}px`;
    } else {
      dropBar.style.left = `${r.left}px`;
      dropBar.style.top = `${(position === "before" ? r.top : r.bottom) - 1.5}px`;
      dropBar.style.width = `${Math.max(r.width, 4)}px`;
      dropBar.style.height = "3px";
    }
  };
  const endDrag = (commit) => {
    if (!drag) return;
    const { el, target } = drag;
    drag = null;
    el.removeAttribute(`${MARK}-dragsrc`);
    document.documentElement.removeAttribute(`${MARK}-dragging`);
    showDrop(null);
    if (commit && target) {
      post({
        type: "gx:moveTo",
        sid: sidOf(el),
        position: target.position,
        ref_sid: sidOf(target.el),
      });
    }
    post({ type: "gx:drag", active: false });
    refresh();
  };
  /** a click here edits the text: it is on the words, or the element has none yet */
  const onWords = (el, x, y) => overText(el, x, y) || !hasVisibleText(el);
  /** the point sits on rendered text of the element: a drag there selects words, it does not move the box */
  const overText = (el, x, y) => {
    const caret = caretAt(x, y);
    const node = caret && caret.startContainer;
    if (!node || node.nodeType !== 3 || !el.contains(node) || !node.textContent.trim()) return false;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) {
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return true;
    }
    return false;
  };
  on(
    document,
    "mousedown",
    (e) => {
      pressed = null;
      if (editing || e.button !== 0 || !selected) return;
      if (e.target === grip) {
        e.preventDefault();
        pressed = { x: e.clientX, y: e.clientY, grip: true };
        return;
      }
      // Alt starts a rubber band even on the selection (see the band below)
      if (e.altKey) return;
      const el = targetOf(e.target);
      if (el !== selected || el === document.body || sidOf(el) === null) return;
      if (overText(el, e.clientX, e.clientY)) return;
      // a replaced element's own drag would otherwise ghost the image under our gesture
      if (REPLACED.has(el.tagName.toLowerCase())) e.preventDefault();
      pressed = { x: e.clientX, y: e.clientY, grip: false };
    },
    true,
  );
  // ---- slide a replaced element sideways inside its container: live margin-left, snapping to
  // left / center / right (written in the toolbar's own auto-margin form so its buttons light up) ----
  const SNAP_PX = 8;
  const setInline = (el, styles) => {
    for (const [prop, val] of Object.entries(styles)) {
      if (val) el.style.setProperty(prop, val);
      else el.style.removeProperty(prop);
    }
  };
  const alignStyles = (align) => ({
    display: "block",
    "margin-left": align === "left" ? "0" : "auto",
    "margin-right": align === "right" ? "0" : "auto",
  });
  const beginSlide = (el, x) => {
    const parent = el.parentElement;
    if (!parent) return false;
    const scale = screenScale(el);
    const pc = window.getComputedStyle(parent);
    const pr = parent.getBoundingClientRect();
    const padL = numPx(pc.paddingLeft);
    const contentW = parent.clientWidth - padL - numPx(pc.paddingRight);
    const avail = Math.max(0, contentW - el.offsetWidth);
    if (avail <= 0) return false;
    const contentLeft = pr.left + (numPx(pc.borderLeftWidth) + padL) * scale;
    // rotation / flip keep the center: the layout left is the visual center minus half the layout width
    const r = el.getBoundingClientRect();
    const center = (r.left + r.width / 2 - contentLeft) / (scale || 1);
    const start = Math.min(avail, Math.max(0, center - el.offsetWidth / 2));
    slide = {
      el,
      x,
      start,
      avail,
      scale,
      moved: false,
      before: {
        display: el.style.display,
        "margin-left": el.style.marginLeft,
        "margin-right": el.style.marginRight,
      },
    };
    document.documentElement.setAttribute(`${MARK}-sliding`, "");
    hover(null);
    post({ type: "gx:drag", active: true });
    return true;
  };
  const applySlide = (styles) => setInline(slide.el, styles);
  const moveSlide = (clientX) => {
    const { start, avail, x, scale } = slide;
    const ml = Math.min(avail, Math.max(0, start + (clientX - x) / (scale || 1)));
    // snapping is a distance on screen: 8 screen px in the element's own layout px
    const snap = SNAP_PX / (scale || 1);
    slide.moved = true;
    if (ml <= snap) applySlide(alignStyles("left"));
    else if (Math.abs(ml - avail / 2) <= snap) applySlide(alignStyles("center"));
    else if (avail - ml <= snap) applySlide(alignStyles("right"));
    else applySlide({ display: "block", "margin-left": `${Math.round(ml)}px`, "margin-right": "auto" });
    refresh();
  };
  const endSlide = (commit) => {
    if (!slide) return;
    const { el, moved, before } = slide;
    slide = null;
    document.documentElement.removeAttribute(`${MARK}-sliding`);
    if (!commit || !moved) setInline(el, before);
    else {
      const styles = {};
      for (const prop of Object.keys(before)) {
        const now = el.style.getPropertyValue(prop);
        if (now !== before[prop]) styles[prop] = now;
      }
      if (Object.keys(styles).length) post({ type: "gx:resize", sid: sidOf(el), styles });
    }
    post({ type: "gx:drag", active: false });
    refresh();
  };
  on(
    document,
    "mousemove",
    (e) => {
      if (slide) {
        e.preventDefault();
        if (!(e.buttons & 1)) return endSlide(false);
        moveSlide(e.clientX);
        return;
      }
      if (drag) {
        e.preventDefault();
        // released outside the frame: the mouseup never reached us
        if (!(e.buttons & 1)) return endDrag(false);
        drag.target = dropTargetAt(e.clientX, e.clientY);
        showDrop(drag.target);
        // keep the page moving when the pointer rides an edge of the viewport
        const edge = 32;
        if (e.clientY < edge) window.scrollBy(0, -12);
        else if (e.clientY > window.innerHeight - edge) window.scrollBy(0, 12);
        return;
      }
      if (!pressed || !(e.buttons & 1)) return;
      if (Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < DRAG_START_PX) return;
      const { x, y, grip: fromGrip } = pressed;
      pressed = null;
      if (!selected || !selected.isConnected) return;
      // a mostly horizontal pull on an image moves it sideways; the grip and vertical pulls reorder
      if (
        !fromGrip &&
        REPLACED.has(selected.tagName.toLowerCase()) &&
        Math.abs(e.clientX - x) > Math.abs(e.clientY - y) &&
        beginSlide(selected, x)
      )
        return moveSlide(e.clientX);
      drag = { el: selected, target: null };
      selected.setAttribute(`${MARK}-dragsrc`, "");
      document.documentElement.setAttribute(`${MARK}-dragging`, "");
      hover(null);
      for (const { el: h } of handles) h.style.display = "none";
      grip.style.display = "none";
      post({ type: "gx:drag", active: true });
    },
    true,
  );
  on(
    document,
    "mouseup",
    () => {
      pressed = null;
      if (slide) {
        swallowClick = true;
        endSlide(true);
        return;
      }
      if (!drag) return;
      swallowClick = true;
      endDrag(true);
    },
    true,
  );
  // the page's own draggable images / links must not start a native drag under ours
  on(
    document,
    "dragstart",
    (e) => {
      e.preventDefault();
    },
    true,
  );

  // ---- events (capture phase: we see them before the page's own handlers) ----
  // a finger cannot drag the box, so a tap anywhere on a text element types in it
  let touched = false;
  on(document, "pointerdown", (e) => (touched = e.pointerType === "touch"), true);
  let hoverRaf = 0;
  let pendingHover = null;
  const flushHover = () => {
    hoverRaf = 0;
    const next = pendingHover;
    pendingHover = null;
    if (!next || editing || drag || resizing || slide) {
      setCursor(null);
      return;
    }
    const el = targetOf(next.target);
    // Compute cursor BEFORE hover(el) writes overlay styles
    const nextCursor = cursorFor(el, next.x, next.y);
    hover(el);
    setCursor(nextCursor, el);
  };
  on(
    document,
    "mousemove",
    (e) => {
      pointer = { x: e.clientX, y: e.clientY };
      if (editing || drag || resizing || slide) {
        pendingHover = null;
        return setCursor(null);
      }
      pendingHover = { x: e.clientX, y: e.clientY, target: e.target };
      if (!hoverRaf) hoverRaf = window.requestAnimationFrame(flushHover);
    },
    true,
  );
  // on the root element only: a capture listener on document would fire for every descendant
  on(document.documentElement, "mouseleave", () => {
    pointer = null;
    pendingHover = null;
    if (hoverRaf) {
      window.cancelAnimationFrame(hoverRaf);
      hoverRaf = 0;
    }
    setCursor(null);
    hover(null);
    pressed = null;
    if (drag) {
      drag.target = null;
      showDrop(null);
    }
  });
  on(
    document,
    "click",
    (e) => {
      if (swallowClick) {
        swallowClick = false;
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const a = e.target && e.target.closest && e.target.closest("a[href]");
      if (a) e.preventDefault();
      if (editing) {
        if (editing.el.contains(e.target)) return;
        finishEdit();
      }
      const el = targetOf(e.target);
      if (!el) {
        // a click on the bare page (body / html) clears the selection like a click on the canvas
        if (e.target === document.body || e.target === document.documentElement) select(null, true);
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      if (e.button === 0 && (e.shiftKey || e.metaKey || e.ctrlKey) && !e.altKey) {
        toggleSelect(el);
        return;
      }
      select(el, true);
      // A single left click on the text itself starts editing with the caret at the click
      // (PowerPoint/WPS); the box around the text only selects, so it stays the drag surface.
      const plain = e.button === 0 && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey;
      if (plain && editMode(el) && (touched || onWords(el, e.clientX, e.clientY))) beginEdit(el, { x: e.clientX, y: e.clientY });
    },
    true,
  );
  // Double-click on the padding / box of a text element (its text already edits on a single
  // click, where the native double-click selects a word)
  on(
    document,
    "dblclick",
    (e) => {
      if (editing) return;
      const el = targetOf(e.target);
      if (!el || !TEXT_TAGS.has(el.tagName.toLowerCase())) return;
      e.preventDefault();
      e.stopPropagation();
      select(el, true);
      beginEdit(el);
    },
    true,
  );
  on(
    document,
    "submit",
    (e) => {
      e.preventDefault();
    },
    true,
  );
  /** a non-collapsed native range inside one direct text run of a source element, as the
   * gx:textSelect message (the host wraps it on bold / italic); null for anything else */
  const textSelection = () => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
    const r = sel.getRangeAt(0);
    if (r.startContainer !== r.endContainer || r.startContainer.nodeType !== 3) return null;
    const node = r.startContainer;
    const el = node.parentElement;
    if (!el || isOwn(el) || sidOf(el) === null) return null;
    // while editing, only a range inside the edited run counts (bold / italic wrap it after the commit)
    if (editing && el !== editing.el) return null;
    return {
      type: "gx:textSelect",
      sid: sidOf(el),
      textNodeIndex: textNodeIndex(el, node),
      start: r.startOffset,
      end: r.endOffset,
    };
  };
  const postTextSelection = () => {
    post(textSelection() || { type: "gx:textSelect", sid: null });
  };
  on(document, "selectionchange", postTextSelection, true);
  // Where white-space collapses the element shows a newline as a space; where it is preserved
  // (pre, pre-wrap, pre-line) the '\n' stays as it is. Pasted whitespace runs collapse to a space.
  const collapsesSpace = (ws) => !ws || /^(normal|nowrap)$/.test(ws);
  const plainFor = (ws, text) => (collapsesSpace(ws) ? text.replace(/\s+/g, " ") : text);
  const composingEnter = (e) => !!(e.isComposing || composing || compEnter);
  let insertingBreak = false;
  /** put a node at the caret of el (no editor command available: tests / minimal engines) */
  const insertAtCaret = (el, node) => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return false;
    const range = sel.getRangeAt(0);
    if (!el.contains(range.commonAncestorContainer)) return false;
    range.deleteContents();
    range.insertNode(node);
    range.setStartAfter(node);
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
    return true;
  };
  /** plain text at the caret: the native command when there is one so undo covers it */
  const insertPlainText = (el, text) => {
    if (typeof document.execCommand === "function") {
      try {
        if (document.execCommand("insertText", false, text)) return;
      } catch {
        // fall through to the range insertion
      }
    }
    insertAtCaret(el, document.createTextNode(text));
  };
  /** a real <br> at the caret where white-space collapses (native so undo covers it) */
  const insertRealBreak = (el) => {
    if (typeof document.execCommand === "function") {
      insertingBreak = true;
      try {
        if (document.execCommand("insertLineBreak")) return;
      } catch {
        // fall through to the range insertion
      } finally {
        insertingBreak = false;
      }
    }
    // no editor command: put the <br> in at the range and add the caret filler the browser
    // would keep after a trailing break
    const br = document.createElement("br");
    if (!insertAtCaret(el, br)) return;
    let next = br.nextSibling;
    while (next && next.nodeType === 3 && next.textContent === "") next = next.nextSibling;
    if (!next && br.parentNode) br.parentNode.insertBefore(document.createElement("br"), br.nextSibling);
  };
  on(
    document,
    "compositionstart",
    () => {
      composing = true;
      compEnter = false;
    },
    true,
  );
  on(
    document,
    "compositionend",
    () => {
      composing = false;
    },
    true,
  );
  on(
    document,
    "beforeinput",
    (e) => {
      if (!editing || e.target !== editing.el || insertingBreak) return;
      const t = e.inputType;
      if (t.startsWith("format") || t === "insertHorizontalRule" || t === "insertLink") {
        e.preventDefault();
      } else if (t === "insertParagraph" || t === "insertLineBreak") {
        e.preventDefault();
        // the Enter that ends an IME composition commits the text, never a line break
        if (composingEnter(e)) {
          compEnter = false;
          return;
        }
        const el = editing.el;
        if (!editing.blockChildren && collapsesSpace(editing.whiteSpace)) insertRealBreak(el);
        else insertPlainText(el, plainFor(editing.whiteSpace, "\n"));
      } else if (e.dataTransfer && (t === "insertFromPaste" || t === "insertFromDrop" || t === "insertReplacementText")) {
        e.preventDefault();
        const text = plainFor(editing.whiteSpace, e.dataTransfer.getData("text/plain"));
        if (text) insertPlainText(editing.el, text);
      }
    },
    true,
  );
  const letterOf = (e) => {
    const key = (e.key || "").toLowerCase();
    if (/^[a-z]$/.test(key)) return key;
    // a Korean keyboard sends its own letter; the key's place says which one it is
    const code = /^Key([A-Z])$/.exec(e.code || "");
    return code ? code[1].toLowerCase() : "";
  };
  /** Tab in a table goes on to the next cell */
  const nextCell = (e) => {
    const cell = editing.el.closest("td, th");
    if (!cell) return;
    e.preventDefault();
    const cells = Array.from(cell.closest("table").querySelectorAll("td, th"));
    const next = cells[cells.indexOf(cell) + (e.shiftKey ? -1 : 1)];
    if (!next) return;
    finishEdit();
    select(next, true);
    beginEdit(next);
  };
  const COMMANDS = {
    Delete: "delete",
    Backspace: "delete",
    ArrowUp: "prev",
    ArrowDown: "next",
    ArrowLeft: "parent",
    ArrowRight: "child",
    Escape: "escape",
  };
  on(
    window,
    "keydown",
    (e) => {
      const mod = (e.metaKey || e.ctrlKey) && !e.altKey;
      const letter = mod ? letterOf(e) : "";
      if (editing) {
        if (e.isComposing || composing || e.keyCode === 229) {
          // the Enter that ends a Korean composition commits the text, never a line break
          if (e.key === "Enter" && !mod) compEnter = true;
          return;
        }
        compEnter = false;
        if (e.key === "Tab") nextCell(e);
        else if (e.key === "Escape" || (e.key === "Enter" && mod)) {
          // typed input is kept, as in Slides
          e.preventDefault();
          finishEdit();
        } else if (letter === "b" || letter === "i") {
          // commit the run first, then hand the host the range again and the command
          e.preventDefault();
          const range = textSelection();
          if (!range) return;
          finishEdit();
          post(range);
          post({ type: "gx:keyCommand", command: letter === "b" ? "bold" : "italic" });
        }
        return;
      }
      if ((drag || slide) && e.key === "Escape") {
        e.preventDefault();
        if (drag) endDrag(false);
        else endSlide(false);
        return;
      }
      if (isFieldTarget(e.target)) return;
      const history = letter === "z" ? (e.shiftKey ? "redo" : "undo") : letter === "y" ? "redo" : "";
      if (history) {
        e.preventDefault();
        post({ type: "gx:keyCommand", command: history });
        return;
      }
      if (!selected) return;
      if (e.key === "Enter" && editMode(selected)) {
        e.preventDefault();
        beginEdit(selected);
        return;
      }
      const command = mod
        ? { b: "bold", i: "italic", d: "duplicate" }[letter]
        : e.altKey
          ? { ArrowUp: "moveUp", ArrowDown: "moveDown" }[e.key]
          : COMMANDS[e.key];
      if (!command) return;
      e.preventDefault();
      post({ type: "gx:keyCommand", command });
    },
    true,
  );
  on(
    window,
    "keyup",
    (e) => {
      if (e.key === "Enter") compEnter = false;
    },
    true,
  );
  // typing itself is reported so that the host knows the page has changed before the commit
  on(
    document,
    "input",
    () => {
      if (!editing) return;
      post({ type: "gx:typing" });
      // the box follows the text as it grows
      scheduleRefresh();
    },
    true,
  );
  let refreshRaf = 0;
  let refreshGeometryOnly = true;
  const scheduleRefresh = (geometryOnly = false) => {
    if (!geometryOnly) refreshGeometryOnly = false;
    if (refreshRaf) return;
    refreshRaf = window.requestAnimationFrame(() => {
      refreshRaf = 0;
      const geomOnly = refreshGeometryOnly;
      refreshGeometryOnly = true;
      refresh(geomOnly);
    });
  };
  on(window, "scroll", () => scheduleRefresh(true), true);
  on(window, "resize", () => scheduleRefresh(false));
  on(document, "focusout", (e) => {
    if (editing && e.target === editing.el) finishEdit();
  });

  // ---- rubber band: drag from a spot that is neither the selection nor text (or anywhere with
  // Alt held), and everything the rectangle fully encloses is selected (the outermost such
  // elements, like a slide editor). Held at an edge of the viewport, the page keeps scrolling. ----
  let band = null;
  const BAND_START = 5;
  const BAND_EDGE = 32;
  /** px per frame toward the edge the pointer rides (0 when it is not near one) */
  const edgeStep = (pos, size) => {
    const edge = BAND_EDGE;
    const step = 20;
    if (pos < edge) return -Math.ceil((Math.min(edge, edge - pos) / edge) * step);
    if (pos > size - edge) return Math.ceil((Math.min(edge, pos - (size - edge)) / edge) * step);
    return 0;
  };
  const drawBand = () => {
    const r = bandRect(band, band.at.x, band.at.y);
    band.box.style.left = `${r.left}px`;
    band.box.style.top = `${r.top}px`;
    band.box.style.width = `${r.right - r.left}px`;
    band.box.style.height = `${r.bottom - r.top}px`;
  };
  const bandScroll = () => {
    if (!band || !band.box) return;
    band.frame = 0;
    const dx = edgeStep(band.at.x, window.innerWidth);
    const dy = edgeStep(band.at.y, window.innerHeight);
    if (!dx && !dy) return;
    const before = [window.scrollX, window.scrollY];
    window.scrollBy(dx, dy);
    // the page can scroll no further: stop asking every frame
    if (window.scrollX === before[0] && window.scrollY === before[1]) return;
    drawBand();
    band.frame = window.requestAnimationFrame(bandScroll);
  };
  /** within this of a side of the page, the band reaches that side: a row as wide as the page
   * can only be enclosed by a band that starts on its very first pixel otherwise */
  const BAND_SNAP = 16;
  const bandRect = (from, x, y) => {
    const x0 = from.x - window.scrollX;
    const y0 = from.y - window.scrollY;
    // the visible page, without the scrollbar
    const width = document.documentElement.clientWidth;
    let left = Math.min(x0, x);
    let right = Math.max(x0, x);
    if (left < BAND_SNAP) left = Math.min(left, 0);
    if (width - right < BAND_SNAP) right = Math.max(right, width);
    return { left, top: Math.min(y0, y), right, bottom: Math.max(y0, y) };
  };
  const enclosedBy = (r) => {
    const out = [];
    const walk = (parent) => {
      for (const el of parent.children) {
        if (isOwn(el) || out.length >= 200) continue;
        const b = el.getBoundingClientRect();
        const sized = b.width > 0 && b.height > 0;
        // half a pixel of slack: a box laid out at a fraction sits on the band's snapped edge
        const inside = sized && b.left >= r.left - 0.5 && b.right <= r.right + 0.5 && b.top >= r.top - 0.5 && b.bottom <= r.bottom + 0.5;
        if (inside && sidOf(el) !== null) out.push(el);
        // a box of no size (display: contents) can still hold boxes that are enclosed
        else if (
          !ATOMIC.has(el.tagName.toLowerCase()) &&
          (!sized || (b.right > r.left && b.left < r.right && b.bottom > r.top && b.top < r.bottom))
        )
          walk(el);
      }
    };
    if (document.body) walk(document.body);
    return out;
  };
  const endBand = (commit, x, y) => {
    const done = band;
    band = null;
    if (!done || !done.box) return;
    if (done.frame) window.cancelAnimationFrame(done.frame);
    done.box.remove();
    document.documentElement.removeAttribute(`${MARK}-banding`);
    post({ type: "gx:drag", active: false });
    if (!commit) return;
    const found = enclosedBy(bandRect(done, x, y));
    // with shift / ctrl the band adds to what is selected, like the click does
    const kept = done.additive && selected ? [selected, ...extras] : [];
    const next = [...kept.filter((k) => !found.some((f) => f.contains(k) || k.contains(f))), ...found];
    if (!next.length) {
      select(null, true);
      return;
    }
    const [first, ...rest] = next;
    if (first !== selected) select(first, true);
    setExtras(rest, true);
  };
  on(
    document,
    "mousedown",
    (e) => {
      band = null;
      // a new press: a click still owed to the last drag never came and must not eat this one
      swallowClick = false;
      if (editing || e.button !== 0 || isOwn(e.target)) return;
      if (e.altKey) {
        // Alt: a band from anywhere, so a page made of text and full-width boxes still has a
        // place to start one. No word selection or native drag starts under it.
        e.preventDefault();
      } else {
        const el = targetOf(e.target);
        // pressing the selection drags it; pressing words is for the text
        if (el && (el === selected || extras.includes(el))) return;
        if (el && overText(el, e.clientX, e.clientY)) return;
      }
      band = {
        x: e.clientX + window.scrollX,
        y: e.clientY + window.scrollY,
        at: { x: e.clientX, y: e.clientY },
        additive: e.shiftKey || e.metaKey || e.ctrlKey,
        box: null,
        frame: 0,
      };
    },
    true,
  );
  on(
    document,
    "mousemove",
    (e) => {
      if (!band) return;
      if (!(e.buttons & 1)) return endBand(false);
      if (!band.box) {
        // the pointer's own travel, not the band's (a snapped side would start it at once)
        const dx = Math.abs(e.clientX + window.scrollX - band.x);
        const dy = Math.abs(e.clientY + window.scrollY - band.y);
        if (dx < BAND_START && dy < BAND_START) return;
        band.box = document.createElement("div");
        band.box.setAttribute(MARK, "");
        band.box.setAttribute(`${MARK}-band`, "");
        document.documentElement.appendChild(band.box);
        document.documentElement.setAttribute(`${MARK}-banding`, "");
        const native = window.getSelection();
        if (native) native.removeAllRanges();
        hover(null);
        post({ type: "gx:drag", active: true });
      }
      e.preventDefault();
      band.at = { x: e.clientX, y: e.clientY };
      drawBand();
      if (!band.frame) bandScroll();
    },
    true,
  );
  on(
    document,
    "mouseup",
    (e) => {
      if (!band || !band.box) {
        band = null;
        return;
      }
      // the click that follows this release belongs to the band, not to what is under it
      swallowClick = true;
      endBand(true, e.clientX, e.clientY);
    },
    true,
  );

  return {
    select: (sid) => {
      select(sid === null ? null : bySid(sid), false);
      if (selected && selected.scrollIntoView) selected.scrollIntoView({ block: "nearest" });
      return selected ? fingerprint(selected) : null;
    },
    selectExtra: (sids) => {
      if (selected)
        setExtras(
          sids.map(bySid).filter((el) => el && el !== selected),
          false,
        );
    },
    /** live preview only: the host commits the same declarations to the source afterwards */
    previewStyle: (sid, styles) => {
      const el = bySid(sid);
      if (!el) return;
      for (const [prop, val] of Object.entries(styles)) {
        if (val === null) el.style.removeProperty(prop);
        else el.style.setProperty(prop, val);
      }
      refresh();
    },
    beginTextEdit: (sid) => {
      select(bySid(sid), false);
      beginEdit(selected);
    },
    finishEdit,
    editResult,
    /** the element of a source id, so that the host can renumber what an edit rewrote */
    elementOf: bySid,
    refresh,
    dispose: () => {
      undo.forEach((off) => off());
      if (observer) observer.disconnect();
      for (const el of Array.from(document.querySelectorAll(`[${MARK}]`))) el.remove();
    },
  };
}
