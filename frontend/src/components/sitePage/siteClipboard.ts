import { SID_ATTR } from "./ieum/instrument";

type TClip = { html: string; text: string };

type Options = {
  /** 고른 요소를 담은 것. 고른 것이 없으면 null */
  copy: () => TClip | null;
  /** 짧은 그림 주소를 다른 문서에서도 열리는 원래 주소로 */
  full: (html: string) => string;
  remove: () => void;
  paste: (clip: TClip) => void;
  choose: (sid: number) => void;
  onImage: (file: File) => void;
};

/** 홈페이지에서 요소를 복사하고 붙여 넣기, 그림 붙여 넣고 끌어다 놓기. 글을 치는 동안의 글 복사는 브라우저에 맡긴다. */
export const siteClipboard = (doc: Document, { copy, full, remove, paste, choose, onImage }: Options) => {
  const typing = () => !!doc.querySelector("[contenteditable]");
  const imageIn = (data: DataTransfer | null) => Array.from(data?.files || []).find((file) => file.type.startsWith("image/"));

  const onCopy = (event: ClipboardEvent) => {
    if (typing() || !event.clipboardData || doc.getSelection()?.isCollapsed === false) return;
    const clip = copy();
    if (!clip) return;
    event.preventDefault();
    event.clipboardData.setData("text/html", full(clip.html));
    event.clipboardData.setData("text/plain", clip.text);
    if (event.type === "cut") remove();
  };
  const onPaste = (event: ClipboardEvent) => {
    const image = imageIn(event.clipboardData);
    if (!image && typing()) return;
    event.preventDefault();
    if (image) onImage(image);
    else paste({ html: event.clipboardData?.getData("text/html") || "", text: event.clipboardData?.getData("text/plain") || "" });
  };
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    const image = imageIn(event.dataTransfer);
    if (!image) return;
    const under = (event.target as Element | null)?.closest?.(`body [${SID_ATTR}]`);
    if (under) choose(Number(under.getAttribute(SID_ATTR)));
    onImage(image);
  };
  const listeners: [string, (event: any) => void][] = [
    ["copy", onCopy],
    ["cut", onCopy],
    ["paste", onPaste],
    ["dragover", (event: DragEvent) => event.preventDefault()],
    ["drop", onDrop],
  ];
  listeners.forEach(([name, listener]) => doc.addEventListener(name, listener, true));
  return () => listeners.forEach(([name, listener]) => doc.removeEventListener(name, listener, true));
};
