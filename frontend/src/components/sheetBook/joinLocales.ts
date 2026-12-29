type TLocale = { [key: string]: unknown };
const isGroup = (value: unknown): value is TLocale => !!value && typeof value === "object" && !Array.isArray(value);

/** 번역 묶음을 잇는다. 엔진의 mergeLocales는 첫 층만 이어서, 같은 묶음을 조금 고치면 그 묶음의 나머지 글이 사라진다. */
export const joinLocales = (locales: object[]): TLocale =>
  (locales as TLocale[]).reduce<TLocale>((all, locale) => {
    const next = { ...all };
    for (const [key, value] of Object.entries(locale)) next[key] = isGroup(value) && isGroup(all[key]) ? joinLocales([all[key] as TLocale, value]) : value;
    return next;
  }, {});
