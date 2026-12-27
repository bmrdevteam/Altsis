import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { dropDraft, readDraft, storeDraft, TDeviceDraft } from "utils/deviceDrafts";
import { isSourceMode, TEditorMode } from "./editorModes";
import { SOURCES, TSourceContent } from "./sources";

const EVERY_MS = 30_000;

export type TModeDraft = TDeviceDraft & {
  mode: TEditorMode;
  title: string;
  /** 무엇 위에 고친 것인지(보드 글의 revision). 이어서 쓰다 저장할 때 그사이의 다른 저장과 견준다. */
  revision: number;
};

const bytesOf = async (mode: TEditorMode, content: TSourceContent, title: string): Promise<ArrayBuffer> =>
  isSourceMode(mode) ? (await SOURCES[mode].toFile(content, title)).arrayBuffer() : (new TextEncoder().encode(content as string).buffer as ArrayBuffer);
/** 임시글에 든 원본. 문서 모드면 글 */
export const contentOfDraft = async ({ mode, bytes }: TModeDraft): Promise<TSourceContent> =>
  isSourceMode(mode) ? SOURCES[mode].fromBytes(bytes) : new TextDecoder().decode(bytes);

/** 쓰는 화면이 알려 주는 것 */
export type TDraftSource = {
  /** 저장하지 않은 것이 있는 모드. 없으면 null */
  unsavedMode: () => TEditorMode | null;
  /** 고칠 때마다 오르는 수 */
  edits: { readonly current: number };
  /** 쓰던 것을 멈추지 않고 본 그 모드의 지금 내용 */
  peek: () => Promise<TSourceContent | null>;
  /** 화면이 사라질 때, 고치는 칸이 넘겨주지 않아도 아는 내용 */
  held?: () => TSourceContent | null;
};

type Args = {
  /** 문서를 다 불러와 고칠 수 있다 */
  active: boolean;
  userId?: string;
  /** 쓰는 자리. 사람마다 따로 둔다 */
  place: string;
  title: string;
  revision?: () => number;
  source: TDraftSource;
  /** 화면이 쓰던 것을 이미 들고 다시 열렸다(칸이 가려졌다 나옴). 임시글보다 새것이라 묻지 않는다. */
  resumed?: boolean;
};

/**
 * 파일이 원본인 모드의 임시글(보드 문서, 활동 양식의 에디터 칸). 글 에디터의 임시글(useEditorDraft)처럼 고친 뒤 30초마다, 그리고 화면을 가리거나 떠날 때 이 기기에 남긴다.
 * 남은 임시글을 이어 쓸지 고르기 전에는 그것을 덮지 않고 새로 쓴 것을 따로 둔다.
 */
const useModeDraft = (args: Args) => {
  const { active, userId, place } = args;
  const latest = useRef(args);
  latest.current = args;
  const [found, setFound] = useState<TModeDraft | null>(null);
  /** 아직 고르지 않은 임시글이 있다(찾는 중 포함) */
  const pending = useRef(true);
  const kept = useRef(0);
  const gone = useRef(false);
  /** 쓰기와 지우기를 차례대로 한다. 저장한 뒤 지운 것이 늦게 끝난 쓰기로 되살아나지 않는다. */
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const inLine = (work: () => Promise<unknown>) => {
    line.current = line.current.then(work).catch((error) => console.warn("MODE_DRAFT", error));
    return line.current;
  };
  const spot = place;
  const nextSpot = `${place}:next`;

  const keep = (read: () => Promise<TSourceContent | null>) => {
    const { source, title, revision } = latest.current;
    const mode = source.unsavedMode();
    if (!userId || !mode) return;
    const at = source.edits.current;
    const base = revision?.() ?? 0;
    void inLine(async () => {
      const content = await read();
      if (content === null || source.unsavedMode() !== mode) return;
      const bytes = await bytesOf(mode, content, title);
      // 파일로 만드는 사이에 저장이 끝났을 수 있다
      if (source.unsavedMode() !== mode) return;
      await storeDraft<TModeDraft>(userId, pending.current ? nextSpot : spot, { bytes, mode, title, revision: base });
      kept.current = at;
    });
  };
  const keepRef = useRef(keep);
  keepRef.current = keep;

  useEffect(() => {
    if (!active || !userId) return undefined;
    let live = true;
    pending.current = !latest.current.resumed;
    const look = async () => {
      const draft = (await readDraft<TModeDraft>(userId, spot)) ?? (await readDraft<TModeDraft>(userId, nextSpot));
      if (!live) return;
      pending.current = !!draft;
      setFound(draft ?? null);
    };
    if (pending.current) void look();
    const tick = () => {
      if (latest.current.source.edits.current !== kept.current) keepRef.current(latest.current.source.peek);
    };
    const onHide = () => document.visibilityState === "hidden" && tick();
    const timer = window.setInterval(tick, EVERY_MS);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      live = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [active, userId, spot, nextSpot]);

  // 고치는 칸보다 먼저 정리되므로, 칸이 마지막 내용을 넘길 때 화면을 떠나는 중인지 안다
  useLayoutEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      const held = latest.current.source.held?.() ?? null;
      if (held !== null) keepRef.current(async () => held);
    };
  }, []);

  const drop = useCallback(() => {
    pending.current = false;
    setFound(null);
    if (!userId) return;
    void inLine(() => Promise.all([dropDraft(userId, spot), dropDraft(userId, nextSpot)]));
  }, [userId, spot, nextSpot]);

  return {
    /** 이어 쓸지 고르지 않은 임시글 */
    found,
    /** 이어서 쓴다. 다음에 저장할 때까지 임시글은 그대로 둔다. */
    take: () => {
      pending.current = false;
      setFound(null);
    },
    /** 남은 임시글을 버린다 */
    drop,
    /** 저장했으니 쓰던 것의 임시글을 지운다. 아직 고르지 않은 앞 임시글은 남긴다. */
    saved: () => {
      if (!pending.current) drop();
      else if (userId) void inLine(() => dropDraft(userId, nextSpot));
    },
    /** 고치는 칸이 사라질 때의 마지막 내용. 모드만 바꾼 것이면 화면이 들고 있어 남기지 않는다. */
    onClose: (content: TSourceContent) => {
      if (gone.current) keepRef.current(async () => content);
    },
  };
};

export default useModeDraft;
