/**
 * @file 학원 추가 화면의 「시작 양식」 고르기(#2798): 빈 학원, 또는 「전체」 꾸러미 하나.
 * 꾸러미를 고르면 담긴 것을 갈래마다 보여 주고(갈래를 꺼서 뺄 수 있다), 첫 학교와 첫 학기의 이름을 적는다.
 * 값은 부르는 쪽이 들고 있다(value가 null이면 빈 학원).
 * 학원 관리자의 학교 추가 창(#2808)도 이 고르기를 쓴다: 보이는 범위(우리 학교·전체)와 빈 쪽의 이름, 적을 칸(첫 학기만)을 바꿔 부른다.
 */
import { useCallback, useEffect, useId, useRef, useState } from "react";
import i18n from "i18n";
import useTemplateAPI from "hooks/useTemplateAPI";
import {
  PACK_PARTS,
  TPackPart,
  TPackPayload,
  TTemplate,
  TTemplateDetail,
  TTemplateScope,
} from "types/template";
import { packGroups } from "components/template/packTemplates";
import pickerStyle from "components/template/template.module.scss";
import {
  SEASON_NAME_MAX,
  TStarterDraft,
  TStarterFallback,
  newStarterDraft,
} from "./starter";
import style from "./starter.module.scss";

type Props = {
  /** null이면 빈 학원 */
  value: TStarterDraft | null;
  onChange: (next: TStarterDraft | null) => void;
  /** 학교 칸을 비웠을 때 쓰일 값. 그 칸의 흐린 글로 보인다 */
  fallback: TStarterFallback;
  disabled?: boolean;
  /** 고를 수 있는 꾸러미의 범위. 기본은 「전체」(학원 추가) */
  scope?: TTemplateScope | TTemplateScope[];
  /** 꾸러미 없이 시작하는 쪽의 이름. 기본은 「빈 학원」 */
  emptyLabel?: string;
  /** 적을 칸. 기본은 전부(첫 학교와 첫 학기). 학교 추가 창은 첫 학기만 적는다 */
  fields?: readonly TStarterField[];
};

export type TStarterField = "schoolId" | "schoolName" | "year" | "term";

const GLOBAL_ONLY: TTemplateScope = "global";

const FIELDS = [
  { key: "schoolId", label: "owner:col.schoolId", max: 20 },
  { key: "schoolName", label: "owner:col.schoolName", max: 20 },
  { key: "year", label: "owner:col.year", max: SEASON_NAME_MAX },
  { key: "term", label: "owner:col.term", max: SEASON_NAME_MAX },
] as const;

const StarterPackPicker = ({
  value,
  onChange,
  fallback,
  disabled,
  scope = GLOBAL_ONLY,
  emptyLabel,
  fields,
}: Props) => {
  const TemplateAPI = useTemplateAPI();
  const headingId = useId();
  const fieldId = useId();
  /** null이면 불러오는 중 */
  const [packs, setPacks] = useState<TTemplate[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [details, setDetails] = useState<
    Record<string, TTemplateDetail<TPackPayload>>
  >({});
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const scopeKey = [scope].flat().join(",");
  const load = useCallback(async () => {
    setLoadFailed(false);
    setPacks(null);
    try {
      const { templates } = await TemplateAPI.RTemplates({
        query: { kind: "pack", scope },
      });
      if (alive.current) setPacks(templates);
    } catch (err) {
      if (!alive.current) return;
      setPacks([]);
      setLoadFailed(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- scope는 그릴 때마다 새 배열일 수 있어 값으로 견준다
  }, [TemplateAPI, scopeKey]);

  useEffect(() => {
    load();
  }, [load]);

  const selectedId = value?.template;
  const detail = selectedId ? details[selectedId] : undefined;
  useEffect(() => {
    if (!selectedId || details[selectedId]) return;
    TemplateAPI.RTemplate<TPackPayload>({ params: { _id: selectedId } })
      .then(({ template }) => {
        if (alive.current)
          setDetails((prev) => ({ ...prev, [selectedId]: template }));
      })
      .catch(() => {
        if (!alive.current) return;
        // 담긴 것을 읽지 못한 꾸러미로는 시작하지 않는다
        setLoadFailed(true);
        onChange(null);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 고른 꾸러미가 바뀔 때만 읽는다
  }, [TemplateAPI, selectedId]);

  const pick = (templateId: string | null) => {
    if (templateId === (selectedId ?? null)) return;
    if (!templateId) return onChange(null);
    // 꾸러미를 바꿔도 적어 둔 학교·학기 이름은 둔다
    onChange({
      ...(value ?? newStarterDraft(templateId)),
      template: templateId,
      parts: [...PACK_PARTS],
    });
  };
  const togglePart = (part: TPackPart) => {
    if (!value) return;
    onChange({
      ...value,
      parts: value.parts.includes(part)
        ? value.parts.filter((one) => one !== part)
        : [...value.parts, part],
    });
  };

  const card = (templateId: string | null, title: string) => {
    const on = templateId === (selectedId ?? null);
    return (
      <button
        key={templateId ?? "empty"}
        type="button"
        role="radio"
        aria-checked={on}
        disabled={disabled}
        className={`${style.card} ${on ? style.cardOn : ""}`}
        onClick={() => pick(templateId)}
      >
        {title}
      </button>
    );
  };

  const groups = packGroups(detail?.payload);

  return (
    <div className={style.starter}>
      <div className={pickerStyle.fieldLabel} id={headingId}>
        {i18n.t("owner:starter.title")}
      </div>
      <div
        className={style.cards}
        role="radiogroup"
        aria-labelledby={headingId}
      >
        {card(null, emptyLabel ?? i18n.t("owner:starter.empty"))}
        {(packs ?? []).map((pack) => card(pack._id, pack.title))}
      </div>
      {packs === null && (
        <div className={pickerStyle.empty}>
          {i18n.t("common:template.loading")}
        </div>
      )}
      {loadFailed && (
        <div className={pickerStyle.empty} role="alert">
          {i18n.t("common:template.loadFailed")}
          <button type="button" className={pickerStyle.textBtn} onClick={load}>
            {i18n.t("common:template.retry")}
          </button>
        </div>
      )}
      {value && (
        <>
          {!detail ? (
            <div className={pickerStyle.empty}>
              {i18n.t("common:template.loading")}
            </div>
          ) : (
            <ul className={style.parts}>
              {groups.map((group) => (
                <li key={group.part}>
                  <label className={pickerStyle.packChoice}>
                    <input
                      type="checkbox"
                      checked={value.parts.includes(group.part)}
                      disabled={disabled}
                      onChange={() => togglePart(group.part)}
                    />
                    <span className={pickerStyle.rowLabel}>
                      {i18n.t(`common:template.pack.part.${group.part}`)}
                    </span>
                    <span className={pickerStyle.rowMeta}>
                      {group.names.length}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          <div className={style.fields}>
            {FIELDS.filter(
              (field) => !fields || fields.includes(field.key),
            ).map((field) => (
              <div key={field.key} className={style.field}>
                <label
                  className={pickerStyle.fieldLabel}
                  htmlFor={`${fieldId}-${field.key}`}
                >
                  {i18n.t(field.label)}
                </label>
                <input
                  id={`${fieldId}-${field.key}`}
                  className={pickerStyle.search}
                  value={value[field.key]}
                  maxLength={field.max}
                  disabled={disabled}
                  placeholder={
                    field.key === "schoolId" || field.key === "schoolName"
                      ? fallback[field.key]
                      : undefined
                  }
                  onChange={(e) =>
                    onChange({ ...value, [field.key]: e.target.value })
                  }
                />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default StarterPackPicker;
