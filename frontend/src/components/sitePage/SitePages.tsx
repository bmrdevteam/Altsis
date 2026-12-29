import { useState } from "react";
import { useTranslation } from "react-i18next";
import SiteButton from "./SiteButton";
import type { TSiteEngine } from "./siteEngine";
import { movePage, removePage, renamePage, TSitePage } from "./sitePages";
import style from "./sitePage.module.scss";

type Props = {
  pages: TSitePage[];
  page: string | null;
  engine: () => TSiteEngine | null;
  onAdd: () => void;
  /** 이름을 적고 있는 쪽 */
  naming: string | null;
  onNaming: (id: string | null) => void;
};

/** 문서 위의 쪽 줄: 쪽을 넘기고, 이름과 차례를 바꾸고, 뺀다. 한 쪽뿐이면 보이지 않는다. */
const SitePages = ({ pages, page, engine, onAdd, naming, onNaming }: Props) => {
  const { t } = useTranslation("editor");
  if (!pages.length || !page) return null;
  const at = pages.findIndex(({ id }) => id === page);
  return (
    <div className={style.pages}>
      <div role="tablist" aria-label={t("site.pages")}>
        {pages.map(({ id, name }) =>
          id === naming ? (
            <NameInput
              key={id}
              name={name}
              onDone={(next) => {
                onNaming(null);
                if (next && next !== name) engine()?.editPages((doc) => renamePage(doc, id, next));
              }}
            />
          ) : (
            <button key={id} type="button" role="tab" aria-selected={id === page} onClick={() => engine()?.turn(id)} onDoubleClick={() => onNaming(id)}>
              {name}
            </button>
          ),
        )}
      </div>
      <SiteButton label={t("site.newPage")} icon="plus" onClick={onAdd} />
      <span className={style.spacer} />
      <SiteButton label={t("site.pageName")} icon="edit" onClick={() => onNaming(page)} />
      <SiteButton label={t("site.pageBefore")} icon="chevronLeft" off={at <= 0} onClick={() => engine()?.editPages((doc) => movePage(doc, page, -1))} />
      <SiteButton label={t("site.pageAfter")} icon="chevronRight" off={at >= pages.length - 1} onClick={() => engine()?.editPages((doc) => movePage(doc, page, 1))} />
      <SiteButton label={t("site.removePage")} icon="trash" onClick={() => engine()?.editPages((doc) => removePage(doc, page))} />
    </div>
  );
};

/** 이름을 적는 칸. Enter나 다른 곳을 누르면 바뀌고 Esc면 그대로다. */
const NameInput = ({ name, onDone }: { name: string; onDone: (name: string) => void }) => {
  const { t } = useTranslation("editor");
  const [typed, setTyped] = useState(name);
  return (
    <input
      aria-label={t("site.pageName")}
      value={typed}
      maxLength={40}
      autoFocus
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setTyped(event.target.value)}
      onBlur={() => onDone(typed.trim())}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Enter") onDone(typed.trim());
        else if (event.key === "Escape") onDone("");
      }}
    />
  );
};

export default SitePages;
