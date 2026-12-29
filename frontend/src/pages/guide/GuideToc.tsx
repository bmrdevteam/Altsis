import i18n from "i18n";
import { KeyboardEvent, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Svg from "assets/svg/Svg";
import useMediaQuery from "hooks/useMediaQuery";
import { GuideTocSection } from "./guidePath";
import style from "./guide.module.scss";

/** 차례를 접는 너비. guide.module.scss의 전환 너비와 같다 */
const FOLDED = "(max-width: 800px)";

type Props = {
  /** 안내 자리의 주소 */
  base: string;
  toc: GuideTocSection[];
  /** 지금 읽는 문서 */
  docKey: string | null;
  onPick: (key: string) => void;
};

const sectionOf = (toc: GuideTocSection[], docKey: string | null) =>
  (
    toc.find(({ key, items }) => key === docKey || items.some((item) => item.key === docKey)) ?? toc[0]
  )?.key ?? null;

/**
 * 안내 문서의 차례. 넓은 화면에서는 왼쪽에 늘 펼쳐 둔다.
 * 휴대폰에서는 위쪽 한 줄만 남기고, 「목차」를 누르면 글 위로 펼친다. 그때 가이드는 한 번에 하나만 펴진다.
 */
const GuideToc = ({ base, toc, docKey, onPick }: Props) => {
  const folded = useMediaQuery(FOLDED);
  const [isOpen, setIsOpen] = useState(false);
  const [openSection, setOpenSection] = useState<string | null>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  // 다른 문서로 옮기면(뒤로 가기도) 접는다
  useEffect(() => setIsOpen(false), [docKey]);

  const toggle = () => {
    setOpenSection(sectionOf(toc, docKey));
    setIsOpen((open) => !open);
  };

  const pick = (key: string) => {
    setIsOpen(false);
    onPick(key);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !folded || !isOpen) return;
    setIsOpen(false);
    toggleRef.current?.focus();
  };

  const activeIf = (isActive: boolean, name: string) => (isActive ? name : "");

  return (
    <nav className={style.toc} aria-label={i18n.t("pages:guide.tocLabel")} onKeyDown={onKeyDown}>
      <div className={style.toc_bar}>
        {/* 문서를 보다가 따라 하기·기능이 있는 Altsis 페이지로 돌아간다 */}
        <Link className={style.toc_title} to={base}>
          {i18n.t("pages:guide.title")}
        </Link>
        {folded && (
          <button
            ref={toggleRef}
            type="button"
            className={style.toc_toggle}
            aria-expanded={isOpen}
            onClick={toggle}
          >
            {i18n.t("pages:guide.toc")}
            <Svg type={isOpen ? "chevronUp" : "chevronDown"} width="18px" height="18px" />
          </button>
        )}
      </div>
      {(!folded || isOpen) && (
        <div className={style.toc_list}>
          <button
            type="button"
            className={`${style.toc_home} ${activeIf(docKey === "INDEX.md", style.toc_home_active)}`}
            onClick={() => pick("INDEX.md")}
          >
            {i18n.t("pages:guide.index")}
          </button>
          {toc.map(({ key, title, items }) => {
            const isSpread = !folded || openSection === key;
            return (
              <div key={key} className={style.toc_section}>
                <button
                  type="button"
                  className={`${style.toc_section_btn} ${activeIf(docKey === key, style.toc_active)}`}
                  aria-expanded={folded ? isSpread : undefined}
                  onClick={() => (folded ? setOpenSection(isSpread ? null : key) : pick(key))}
                >
                  {title}
                  {folded && <Svg type={isSpread ? "chevronUp" : "chevronDown"} width="18px" height="18px" />}
                </button>
                {isSpread && (
                  <div className={style.toc_items}>
                    {items.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        className={`${style.toc_item} ${activeIf(docKey === item.key, style.toc_active)}`}
                        onClick={() => pick(item.key)}
                      >
                        {item.title}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </nav>
  );
};

export default GuideToc;
