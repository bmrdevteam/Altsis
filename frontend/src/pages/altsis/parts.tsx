/** Altsis 페이지의 작은 조각들 */
import i18n from "i18n";
import { ReactNode } from "react";
import { KEYS, KEY_NAME, TKey } from "./guideKeys";
import style from "./altsis.module.scss";

export const KeyCap = ({ name, big = false }: { name: TKey; big?: boolean }) => (
  <span className={`${style.key} ${big ? style.key_big : ""}`} data-key={name}>
    {KEY_NAME[name]}
  </span>
);

export const PageHead = ({ name, title, intro, children }: { name: string; title: string; intro?: string; children?: ReactNode }) => (
  <header className={style.head}>
    <p className={style.eyebrow}>{name}</p>
    <h1>{title}</h1>
    {intro && <p className={style.head_intro}>{intro}</p>}
    {children}
  </header>
);

type TChoice<T extends string> = { value: T; label: string };
/** 하나를 고르는 단추 줄 */
export const Choices = <T extends string>({ label, value, options, onChange }: { label: string; value: T; options: TChoice<T>[]; onChange: (next: T) => void }) => (
  <div className={style.choices} role="group" aria-label={label}>
    {options.map((option) => (
      <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
        {option.label}
      </button>
    ))}
  </div>
);

export type TKeyFilter = TKey | "";
/** 키로 고르고 말로 찾는 줄 */
export const KeyFinder = ({ filter, onFilter, query, onQuery, placeholder }: { filter: TKeyFilter; onFilter: (next: TKeyFilter) => void; query: string; onQuery: (next: string) => void; placeholder: string }) => (
  <div className={style.tools}>
    <Choices<TKeyFilter>
      label={i18n.t("pages:altsis.byKey")}
      value={filter}
      onChange={onFilter}
      options={[{ value: "", label: i18n.t("pages:altsis.all") }, ...KEYS.map((key) => ({ value: key, label: KEY_NAME[key] }))]}
    />
    <input className={style.find} type="search" value={query} placeholder={placeholder} aria-label={placeholder} onChange={(event) => onQuery(event.target.value)} />
  </div>
);

/** 메뉴를 따라가는 길 */
export const MenuPath = ({ path }: { path: string[] }) =>
  path.length ? (
    <ol className={style.path} aria-label={i18n.t("pages:altsis.path")}>
      {path.map((name, i) => (
        <li key={`${i}-${name}`}>{name}</li>
      ))}
    </ol>
  ) : null;

export const Notes = ({ notes }: { notes: string[] }) =>
  notes.length ? (
    <div className={style.notes}>
      <b>{i18n.t("pages:altsis.notes")}</b>
      <ul>
        {notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
    </div>
  ) : null;
