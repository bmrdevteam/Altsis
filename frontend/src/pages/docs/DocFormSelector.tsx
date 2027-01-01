import i18n from "i18n";
import Popup from "components/popup/Popup";
import { useState } from "react";
import style from "style/pages/docs/docs.module.scss";

type Props = {
  forms: { _id: string; title: string }[];
  selectedIds: string[];
  onSelectionChange: (ids: string[]) => void;
  setState: (v: boolean) => void;
};

const DocFormSelector = (props: Props) => {
  const [searchText, setSearchText] = useState<string>("");

  const filteredForms = props.forms.filter((form) =>
    form.title.toLowerCase().includes(searchText.toLowerCase())
  );

  // 아무것도 추리지 않으면(빈 목록) 모두 보인다. 그래서 모두 켠 것과 같고, 마지막 하나는 끌 수 없다.
  const allIds = props.forms.map((form) => form._id);
  const shownIds = props.selectedIds.length > 0 ? props.selectedIds : allIds;
  const allShown = shownIds.length === allIds.length;

  const toggleForm = (id: string) => {
    const next = shownIds.includes(id) ? shownIds.filter((shown) => shown !== id) : [...shownIds, id];
    props.onSelectionChange(next.length === allIds.length ? [] : next);
  };

  return (
    <Popup
      setState={props.setState}
      title={i18n.t("pages:docs.manage")}
      closeBtn
      contentScroll
      style={{ maxWidth: "480px", width: "100%" }}
    >
      <div className={style.selectorSearch}>
        <input
          type="text"
          placeholder={i18n.t("pages:docs.searchDocs")}
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          className={style.selectorInput}
          aria-label={i18n.t("pages:docs.searchDocs")}
        />
      </div>

      <div className={style.selectorHeader}>
        <span className={style.selectorCount}>
          {i18n.t("pages:docs.shownOf", { n: shownIds.length, total: allIds.length })}
        </span>
        <button type="button" className={style.selectorActionBtn} disabled={allShown} onClick={() => props.onSelectionChange([])}>
          {i18n.t("pages:docs.showAll")}
        </button>
      </div>

      <div className={style.selectorList}>
        {filteredForms.map((form) => {
          const shown = shownIds.includes(form._id);
          return (
            <label key={form._id} className={style.selectorItem}>
              <input
                type="checkbox"
                checked={shown}
                disabled={shown && shownIds.length === 1}
                onChange={() => toggleForm(form._id)}
              />
              <span className={style.selectorItemTitle}>{form.title}</span>
            </label>
          );
        })}
        {filteredForms.length === 0 && (
          <div className={style.selectorEmpty}>{i18n.t("pages:docs.noResults")}</div>
        )}
      </div>
    </Popup>
  );
};

export default DocFormSelector;
