import i18n from "i18n";
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import AnswerMenu, { type TAnswerMenuItem } from "./AnswerMenu";
import AnswerIcon from "./answerIcons";
import style from "./MessageActions.module.scss";

export type TMessageAction = TAnswerMenuItem & {
  /** 막대에 바로 보일 일(복사·다시·고치기). 나머지는 ⋯ 메뉴에만 있다. */
  quick?: boolean;
  /** 방금 했다: 그림이 잠깐 체크로 바뀐다. 글로 따로 알리지 않는다. */
  done?: boolean;
};

type Props = {
  own?: boolean;
  /** 막대의 이름(읽어 주는 글): 「답」「내 말」 */
  label: string;
  items: TMessageAction[];
  /** 막대를 띄우지 않는다. 답은 글 아래에 늘 보이는 단추 줄(ActionRow)이 따로 있다. */
  still?: boolean;
  /** 글을 고르는 중에는 막대와 길게 누르기를 끈다. */
  off?: boolean;
  children: ReactNode;
};

/** 길게 누른 것으로 보는 시간과, 그 사이 손가락이 움직여도 되는 거리(넘으면 스크롤로 본다). */
export const LONG_PRESS_MS = 450;
const MOVE_TOLERANCE = 10;
/** 말풍선 위에 막대가 서는 데 드는 높이 */
const BAR_ROOM = 32;
/** 이 위에서 누른 것은 말풍선을 누른 것으로 보지 않는다. */
const INTERACTIVE = "a, button, input, textarea, select, iframe, summary, label, [role='button']";

type RowProps = Pick<Props, "own" | "label" | "items"> & { className: string; byTouch: () => boolean; onMenu?: (open: boolean) => void; children?: ReactNode };

/** 기능 단추 한 줄: 자주 쓰는 일과 ⋯. 뜨는 막대와 답 아래의 줄이 함께 쓴다. */
const Toolbar = ({ own, label, items, className, byTouch, onMenu, children }: RowProps) => {
  const [menu, setMenu] = useState<{ x: number; y: number; sheet: boolean } | null>(null);
  const show = (next: typeof menu) => {
    setMenu(next);
    onMenu?.(!!next);
  };
  const onMore = (event: MouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    show({ x: own ? rect.right - 240 : rect.left, y: rect.bottom, sheet: byTouch() });
  };
  // 막대는 Tab 한 번에 하나로 지나가고, 안에서는 화살표로 움직인다.
  const onBarKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button"));
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[(at + step + buttons.length) % buttons.length]?.focus();
  };
  const quick = items.filter((item) => item.quick);
  return (
    <>
      <div className={className} role="toolbar" aria-label={i18n.t("alter:answer.toolbar", { name: label })} onKeyDown={onBarKey}>
        {quick.map((item, at) => (
          <button key={item.key} type="button" tabIndex={at ? -1 : 0} aria-label={item.label} title={item.label} onClick={item.onSelect}>
            {item.done ? <AnswerIcon name="check" size={18} /> : item.icon}
          </button>
        ))}
        <button type="button" tabIndex={quick.length ? -1 : 0} aria-label={i18n.t("alter:answer.menuAria")} aria-haspopup="menu" title={i18n.t("alter:web.more")} onClick={onMore}>
          <AnswerIcon name="more" size={18} />
        </button>
        {children}
      </div>
      {menu ? <AnswerMenu at={menu} sheet={menu.sheet} items={items} onClose={() => show(null)} /> : null}
    </>
  );
};

const coarse = () => typeof window !== "undefined" && !!window.matchMedia?.("(hover: none)").matches;

/** 답 아래에 늘 보이는 단추 줄. 답에 딸린 카드까지 다 보인 뒤에 선다. */
export const ActionRow = ({ children, ...bar }: Pick<Props, "label" | "items"> & { children?: ReactNode }) => (
  <Toolbar {...bar} className={style.row} byTouch={coarse}>
    {children}
  </Toolbar>
);

/**
 * 말에 붙는 기능 단추. 상단 채팅과 같은 손짓을 쓴다.
 * - 내 말: PC는 마우스를 올리거나 키보드로 오면, 휴대폰은 한 번 누르면 말 위에 막대가 뜬다.
 * - 답(still): 막대 대신 글 아래의 단추 줄이 늘 보인다(ActionRow).
 * - 휴대폰에서 길게 누르면 어느 쪽이든 아래에서 시트가 올라온다.
 */
const MessageActions = ({ own, label, items, still, off, children }: Props) => {
  const root = useRef<HTMLDivElement>(null);
  const press = useRef<{ timer: number; x: number; y: number } | null>(null);
  const touch = useRef({ at: 0, long: false });
  const [shown, setShown] = useState(false);
  const [below, setBelow] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [held, setHeld] = useState(false);

  const clearPress = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  };
  useEffect(() => () => clearPress(), []);

  // 막대는 한 말풍선에만 떠 있는다: 다른 곳을 누르면 사라진다.
  useEffect(() => {
    if (!shown) return undefined;
    const outside = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) setShown(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [shown]);

  if (!items.length) return <>{children}</>;

  const byTouch = () => Date.now() - touch.current.at < 1500;
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    placeBar();
    if (event.pointerType === "mouse" || off) return;
    touch.current = { at: Date.now(), long: false };
    if ((event.target as Element).closest?.(INTERACTIVE)) return;
    clearPress();
    const { clientX: x, clientY: y } = event;
    press.current = {
      x,
      y,
      timer: window.setTimeout(() => {
        press.current = null;
        touch.current.long = true;
        if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(10);
        setShown(false);
        setMenu({ x, y });
      }, LONG_PRESS_MS),
    };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const p = press.current;
    if (p && Math.hypot(event.clientX - p.x, event.clientY - p.y) > MOVE_TOLERANCE) clearPress();
  };
  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    clearPress();
    if (still || off || !byTouch() || touch.current.long || (event.target as Element).closest?.(INTERACTIVE)) return;
    setShown((v) => !v);
  };
  // 휴대폰 브라우저의 길게 누르기 메뉴가 우리 시트와 겹치지 않게 한다. 마우스 오른쪽 단추는 그대로 둔다.
  const onContextMenu = (event: MouseEvent<HTMLDivElement>) => {
    if (!off && byTouch()) event.preventDefault();
  };

  // 대화 맨 위에 걸친 말풍선은 위에 막대가 설 자리가 없어 아래에 띄운다.
  const placeBar = () => {
    const top = root.current?.getBoundingClientRect().top ?? 0;
    const frame = root.current?.closest("[data-alter-scroll]")?.getBoundingClientRect().top ?? 0;
    setBelow(top - frame < BAR_ROOM);
  };

  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- 같은 일을 하는 막대가 키보드로 닿는다
    <div
      ref={root}
      className={`${style.message} ${own ? style.own : ""} ${off ? style.off : ""}`}
      data-below={below || undefined}
      onPointerEnter={placeBar}
      onFocus={placeBar}
      data-shown={shown || held || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={clearPress}
      onPointerCancel={clearPress}
      onPointerLeave={clearPress}
      onClick={onClick}
      onContextMenu={onContextMenu}
    >
      {children}
      {still || off ? null : <Toolbar own={own} label={label} items={items} className={style.bar} byTouch={byTouch} onMenu={setHeld} />}
      {menu ? <AnswerMenu at={menu} sheet items={items} onClose={() => setMenu(null)} /> : null}
    </div>
  );
};

export default MessageActions;
