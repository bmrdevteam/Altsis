import {
  ChangeEvent,
  forwardRef,
  lazy,
  Suspense,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useTranslation } from "react-i18next";
import { usePicturesEnabled } from "hooks/usePictureAPI";
import LookButton from "components/samples/LookButton";
import LookFrame from "components/samples/LookFrame";
import type { TDressedDeck } from "components/samples/deckDraft";
import type { Deck, DeckController, TDeckView, TDraftPictures, TDraftPlaced } from "./deckBundle";
import DeckCover from "./DeckCover";
import { readDeck, TDeckFile, textOf } from "./deckFile";
import DeckPages from "./DeckPages";
import DeckPictureSearch from "./DeckPictureSearch";
import DeckShow from "./DeckShow";
import DeckTools from "./DeckTools";
import { fingerMouse } from "./fingerMouse";
import { readPicture } from "./picture";
import useDeckLook from "./useDeckLook";
import useDeck, { TDeckEngine } from "./useDeck";
import useSize from "./useSize";
import style from "./deck.module.scss";

// 판을 열 때만 읽는다
const DeckLookPanel = lazy(() => import("components/samples/DeckLookPanel"));

export type TDeckEditorHandle = {
  read: () => Promise<TDeckFile>;
  /** 치던 글을 두고 본 지금 내용. 임시 저장이 쓴다 */
  peek: () => Promise<TDeckFile>;
  text: () => string;
  /** 여는 일이 끝났는가(열지 못한 것도 끝난 것이다) */
  opened: () => boolean;
  /** Alter가 읽을 발표. 아직 열리지 않았거나 비어 있으면 null */
  deckView: () => TDeckView | null;
  /** Alter의 초안을 지금 쪽 뒤에 넣거나 있는 쪽을 고친다. 아직 열리지 않았으면 null */
  insertDraft: (draft: TDressedDeck, pictures: TDraftPictures) => Promise<TDraftPlaced | null>;
};

type Props = {
  /** 열 발표. 다른 발표로 바뀌면 새로 연다. */
  file: TDeckFile;
  onEdit?: () => void;
  /** 고친 뒤 칸이 사라질 때 마지막 내용을 넘긴다 */
  onClose?: (file: TDeckFile) => void;
};

/** 발표를 고치는 칸. 엔진과 편집 화면은 이음오피스의 것이다(frontend/deck/ieum/NOTICE). */
const DeckEditor = forwardRef<TDeckEditorHandle, Props>(({ file, onEdit, onClose }, ref) => {
  const { retry, ...state } = useDeck(file);
  const open = useRef<TDeckEditorHandle | null>(null);
  // 다 열리지 않았으면 받은 발표 그대로
  useImperativeHandle(
    ref,
    () => ({
      read: async () => (open.current ? open.current.read() : file),
      peek: async () => (open.current ? open.current.peek() : file),
      text: () => (open.current ? open.current.text() : file.text),
      opened: () => !!open.current || state.status === "failed",
      deckView: () => open.current?.deckView() ?? null,
      insertDraft: async (draft, pictures) => open.current?.insertDraft(draft, pictures) ?? null,
    }),
    [file, state.status],
  );
  return (
    <div className={style.editor}>
      {state.status === "ready" ? (
        <DeckDesk engine={state.engine} deck={state.deck} open={open} onEdit={onEdit} onClose={onClose} />
      ) : (
        <DeckCover failed={state.status === "failed"} onRetry={retry} />
      )}
    </div>
  );
});
DeckEditor.displayName = "DeckEditor";

type DeskProps = Pick<Props, "onEdit" | "onClose"> & {
  engine: TDeckEngine;
  deck: Deck;
  open: { current: TDeckEditorHandle | null };
};

const STAGE_PADDING = 24;
/** 휴대폰: 쪽을 칸 가득 */
const NARROW = 480;
const NARROW_PADDING = 8;

const DeckDesk = ({ engine, deck, open, onEdit, onClose }: DeskProps) => {
  const { t } = useTranslation("editor");
  const { DeckStage } = engine;
  const latest = useRef({ onEdit, onClose });
  latest.current = { onEdit, onClose };
  const edited = useRef(false);
  const markEdited = () => {
    edited.current = true;
    latest.current.onEdit?.();
  };
  const [controller] = useState<DeckController>(() => new engine.DeckController(deck, () => markEdited()));
  const state = useSyncExternalStore(controller.subscribe, controller.getState);
  const picture = useRef<HTMLInputElement>(null);
  const [stage, size, stageBox] = useSize<HTMLDivElement>();
  useEffect(() => (stageBox ? fingerMouse(stageBox) : undefined), [stageBox]);
  const [showing, setShowing] = useState(false);
  const [searching, setSearching] = useState(false);
  const canSearch = usePicturesEnabled();
  const look = useDeckLook(state.slides);
  const worn = useRef(look.worn);
  worn.current = look.worn;

  // 화면에서 떨어지기 전에 치던 글을 마친다
  useLayoutEffect(() => {
    open.current = {
      read: () => {
        controller.settle();
        return readDeck(deck);
      },
      peek: () => readDeck(deck),
      text: () => textOf(deck),
      opened: () => true,
      deckView: () => {
        const view = controller.view();
        return view && { ...view, ...(worn.current && { wears: worn.current }) };
      },
      insertDraft: async (draft, pictures) => {
        const { putDeckDraft } = await import("components/samples/deckDraft");
        return putDeckDraft(controller, draft, pictures, worn.current);
      },
    };
    return () => {
      controller.settle();
      open.current = null;
      controller.dispose();
      const report = edited.current ? latest.current.onClose : undefined;
      if (report)
        readDeck(deck)
          .then(report)
          .catch(console.error)
          .finally(() => deck.dispose());
      else deck.dispose();
    };
  }, [controller, deck, open]);

  const addPicture = async (image: File, at?: { x: number; y: number }) => {
    try {
      const { bytes, ext, width, height } = await readPicture(image);
      controller.addPicture(bytes, ext, { width, height }, at);
    } catch (error) {
      console.error(error);
      alert(t("site.imageFailed"));
    }
  };
  const choosePicture = (event: ChangeEvent<HTMLInputElement>) => {
    const image = event.target.files?.[0];
    event.target.value = "";
    if (image) void addPicture(image);
  };

  const slide = state.slides[state.page];
  const padding = size.width < NARROW ? NARROW_PADDING : STAGE_PADDING;
  const width = Math.min(size.width - padding * 2, ((size.height - padding * 2) * slide.widthPx) / slide.heightPx);
  return (
    // 치는 글은 칸을 떠날 때 발표에 들어가지만, 고쳤다는 것은 치는 때 알린다
    <div className={style.desk} onInput={markEdited}>
      <div onMouseDownCapture={engine.keepSelection}>
        <DeckTools
          state={state}
          deck={controller}
          onImage={() => picture.current?.click()}
          onFindImage={canSearch ? () => setSearching(true) : undefined}
          onShow={() => {
            controller.settle();
            setShowing(true);
          }}
          looks={<LookButton worn={look.worn} open={look.open} onClick={look.toggle} />}
        />
      </div>
      <LookFrame
        trying={look.trying}
        panel={
          look.open &&
          look.worn && (
            <Suspense fallback={null}>
              <DeckLookPanel engine={engine} deck={controller} worn={look.worn} onTry={look.setTrying} onClose={look.close} />
            </Suspense>
          )
        }
      >
        <div className={style.body}>
          <DeckPages engine={engine} state={state} deck={controller} />
          <div ref={stage} className={style.stage}>
            {width > 0 && (
              <DeckStage
                deck={controller}
                width={width}
                prompts={{
                  title: t("slides.prompts.title"),
                  subtitle: t("slides.prompts.subtitle"),
                  body: t("slides.prompts.body"),
                }}
                onImage={addPicture}
              />
            )}
          </div>
        </div>
      </LookFrame>
      <input ref={picture} type="file" accept="image/*" hidden onChange={choosePicture} />
      {searching && <DeckPictureSearch onPick={addPicture} onClose={() => setSearching(false)} />}
      {showing && (
        <DeckShow
          engine={engine}
          slides={state.slides}
          start={state.page}
          onClose={(page) => {
            setShowing(false);
            controller.goTo(page);
          }}
        />
      )}
    </div>
  );
};

export default DeckEditor;
