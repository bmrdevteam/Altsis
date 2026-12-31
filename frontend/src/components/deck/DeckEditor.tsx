import {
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
import usePickPicture from "components/drive/attach/usePickPicture";
import { usePicturesEnabled } from "hooks/usePictureAPI";
import LookButton from "components/samples/LookButton";
import LinkDialog from "components/editorRibbon/LinkDialog";
import LookFrame from "components/samples/LookFrame";
import CropDialog from "components/pictureCrop/CropDialog";
import type { TDressedDeck } from "components/samples/deckDraft";
import type { Deck, DeckController, TDeckView, TDraftPictures, TDraftPlaced } from "./deckBundle";
import DeckChartDialog from "./DeckChartDialog";
import DeckCover from "./DeckCover";
import { readDeck, TDeckFile, textOf } from "./deckFile";
import DeckNotes, { TNotesHandle } from "./DeckNotes";
import DeckPages from "./DeckPages";
import DeckPictureSearch from "./DeckPictureSearch";
import DeckShow from "./DeckShow";
import DeckRibbon from "./DeckRibbon";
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
  /** 그림을 지금 쪽 가운데에 넣는다. 읽지 못하는 그림이면 false */
  insertPicture: (image: File) => Promise<boolean>;
};

type Props = {
  /** 열 발표. 다른 발표로 바뀌면 새로 연다. */
  file: TDeckFile;
  onEdit?: () => void;
  /** 고친 뒤 칸이 사라질 때 마지막 내용을 넘긴다 */
  onClose?: (file: TDeckFile) => void;
};

/** 그림을 지금 쪽에 넣는다. 읽지 못하는 그림이면 false */
const putPicture = async (controller: DeckController, image: File, at?: { x: number; y: number }): Promise<boolean> => {
  try {
    const { bytes, ext, width, height } = await readPicture(image);
    controller.addPicture(bytes, ext, { width, height }, at);
    return true;
  } catch (error) {
    console.error(error);
    return false;
  }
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
      insertPicture: async (image) => open.current?.insertPicture(image) ?? false,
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

/** 메모가 있는 발표는 메모 칸을 펴고 연다 */
const hasNotes = (deck: Deck) => deck.slides.some((_, page) => deck.facts(page).notes);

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
  const [stage, size, stageBox] = useSize<HTMLDivElement>();
  useEffect(() => (stageBox ? fingerMouse(stageBox) : undefined), [stageBox]);
  const [showing, setShowing] = useState(false);
  const [searching, setSearching] = useState(false);
  const [pages, setPages] = useState(true);
  const [noting, setNoting] = useState(() => hasNotes(deck));
  const notes = useRef<TNotesHandle>(null);
  const [asking, setAsking] = useState<"link" | "chart" | "crop" | null>(null);
  const canSearch = usePicturesEnabled();
  const look = useDeckLook(state.slides);
  const worn = useRef(look.worn);
  worn.current = look.worn;

  // 화면에서 떨어지기 전에 치던 글을 마친다
  useLayoutEffect(() => {
    open.current = {
      read: () => {
        notes.current?.settle();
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
        const placed = await putDeckDraft(controller, draft, pictures, worn.current);
        // 메모를 적었으면 보이게 편다
        if (placed && (draft.pages.some((page) => page.notes) || draft.edits?.ops.some(({ op }) => op === "notes"))) setNoting(true);
        return placed;
      },
      insertPicture: (image) => putPicture(controller, image),
    };
    return () => {
      // 떠나는 때의 메모 칸이 있어야 한다
      notes.current?.settle(); // eslint-disable-line react-hooks/exhaustive-deps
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
    if (!(await putPicture(controller, image, at))) alert(t("site.imageFailed"));
  };
  const picture = usePickPicture(addPicture);

  const crop = asking === "crop" ? controller.cropping() : null;
  const linked = asking === "link" ? controller.link() : null;
  const slide = state.slides[state.page];
  const padding = size.width < NARROW ? NARROW_PADDING : STAGE_PADDING;
  const width = Math.min(size.width - padding * 2, ((size.height - padding * 2) * slide.widthPx) / slide.heightPx);
  return (
    // 치는 글은 칸을 떠날 때 발표에 들어가지만, 고쳤다는 것은 치는 때 알린다
    <div className={style.desk} onInput={markEdited}>
      <div onMouseDownCapture={engine.keepSelection}>
        <DeckRibbon
          state={state}
          deck={controller}
          onImage={picture.pick}
          onFindImage={canSearch ? () => setSearching(true) : undefined}
          onShow={() => {
            notes.current?.settle();
            controller.settle();
            setShowing(true);
          }}
          pages={pages}
          onPages={() => setPages(!pages)}
          onAsk={setAsking}
          noting={noting}
          onNotes={() => setNoting(!noting)}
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
          {pages && <DeckPages engine={engine} state={state} deck={controller} />}
          <div className={style.writing}>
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
            {noting && <DeckNotes ref={notes} deck={controller} page={state.page} />}
          </div>
        </div>
      </LookFrame>
      {picture.layer}
      {searching && <DeckPictureSearch onPick={addPicture} onClose={() => setSearching(false)} />}
      {asking === "link" && (
        <LinkDialog
          goal={linked && ("page" in linked ? { place: String(linked.page) } : linked)}
          places={state.slides.map((_, page) => ({ id: String(page), name: t("slides.linkPage", { n: page + 1 }) }))}
          onPick={(goal) => controller.setLink(goal && ("place" in goal ? { page: Number(goal.place) } : goal))}
          onClose={() => setAsking(null)}
        />
      )}
      {asking === "chart" && <DeckChartDialog chart={controller.chart()} onPick={(chart) => controller.putChart(chart)} onClose={() => setAsking(null)} />}
      {asking === "crop" && crop && <CropDialog src={crop.src} rect={crop.rect} onPick={(rect) => controller.crop(rect)} onClose={() => setAsking(null)} />}
      {showing && (
        <DeckShow
          engine={engine}
          deck={deck}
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
