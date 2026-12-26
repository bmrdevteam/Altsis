import { lazy, ReactNode, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import editor from "components/markdown/markdown.module.scss";
import { wornDocLook } from "components/samples/docWorn";
import type { TLookId } from "components/samples/looks";
import { PAGE_VIEW_ATTR } from "components/markdown/hooks/usePageView";
import style from "./docLook.module.scss";

// 판을 열 때만 읽는다
const MarkdownWysiwygView = lazy(() => import("components/markdown/MarkdownWysiwygView"));
const DocLookPanel = lazy(() => import("components/samples/DocLookPanel"));

/** 쓰고 있는 문서의 스타일과, 판을 열었는지 */
export const useDocLook = (content: string) => {
  const [open, setOpen] = useState(false);
  const worn = useMemo(() => wornDocLook(content), [content]);
  return { worn, open: open && !!worn, toggle: () => setOpen((on) => !on), close: () => setOpen(false) };
};
export type TDocLook = ReturnType<typeof useDocLook>;

/** 판을 여닫는 단추. 스타일이 있는 문서에만 보인다 */
export const DocLookButton = ({ look }: { look: TDocLook }) => {
  const { t } = useTranslation("editor");
  const { t: nameOf } = useTranslation("boards");
  if (!look.worn) return null;
  const name = nameOf(`sample.look.${look.worn}`);
  return (
    <button
      type="button"
      className={style.button}
      title={t("site.look.open")}
      aria-label={t("site.look.now", { name })}
      aria-expanded={look.open}
      onClick={look.toggle}
    >
      {t("site.look.title")} <b>{name}</b>
    </button>
  );
};

/** 편집기가 문서를 굴려 보이는 칸 */
const scrollerIn = (box: HTMLElement | null) => box?.querySelector<HTMLElement>(`[data-editor-root] .${editor.tiptapContent}`) ?? null;

type TTrial = { id: TLookId; text: string; paged: boolean; top: number; left: number; width: number; height: number };

type Props = { look: TDocLook; content: string; onChange: (text: string) => void; children: ReactNode };

/** 편집기 옆에 「스타일」 판을 두고, 입혀 보는 동안에는 편집기 위에 읽기 전용으로 그린다(쓰던 글과 되돌리기는 건드리지 않는다). */
const DocLookFrame = ({ look, content, onChange, children }: Props) => {
  const { t } = useTranslation("editor");
  const { t: nameOf } = useTranslation("boards");
  const pane = useRef<HTMLDivElement>(null);
  const cover = useRef<HTMLDivElement>(null);
  const [trial, setTrial] = useState<TTrial | null>(null);

  const tryOn = (id: TLookId | null, text: string | null) => {
    const scroller = scrollerIn(pane.current);
    if (!id || text === null || !scroller || !pane.current) return setTrial(null);
    const [outer, inner] = [pane.current, scroller].map((element) => element.getBoundingClientRect());
    const paged = !!scroller.closest(`[${PAGE_VIEW_ATTR}]`);
    setTrial({ id, text, paged, top: inner.top - outer.top, left: inner.left - outer.left, width: inner.width, height: inner.height });
  };
  // 보던 자리를 맞춘다
  useEffect(() => {
    const [from, to] = [scrollerIn(pane.current), cover.current?.querySelector(`.${editor.tiptapContent}`)];
    if (trial && from && to) requestAnimationFrame(() => (to.scrollTop = from.scrollTop));
  }, [trial]);

  return (
    <div className={style.frame}>
      <div className={style.pane} ref={pane}>
        {children}
        {look.open && (
          <div
            ref={cover}
            className={`${editor.editor} ${style.cover}`}
            style={trial ? { top: trial.top, left: trial.left, width: trial.width, height: trial.height } : { visibility: "hidden" }}
            aria-hidden
            {...(trial?.paged && { [PAGE_VIEW_ATTR]: "" })}
          >
            <Suspense fallback={null}>
              <MarkdownWysiwygView content={trial?.text ?? ""} />
            </Suspense>
          </div>
        )}
        {trial && (
          <p className={style.trying} role="status">
            {t("site.look.trying", { name: nameOf(`sample.look.${trial.id}`) })}
          </p>
        )}
      </div>
      {look.open && look.worn && (
        <Suspense fallback={null}>
          <DocLookPanel worn={look.worn} content={content} onTry={tryOn} onPick={onChange} onClose={look.close} />
        </Suspense>
      )}
    </div>
  );
};

export default DocLookFrame;
