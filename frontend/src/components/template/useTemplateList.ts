/**
 * @file 템플릿 고르기 창의 목록 읽기(#2801): 범위(우리 학교 · 전체)와 언어로 좁혀 서버에서 읽는다.
 * 창이 보여 줄 종류들을 한 번에 읽는다(#2813).
 *  - 「우리 학교」: 우리 학원의 것(우리 학교 + 내가 만든 나만). 언어로 가르지 않는다(전과 같다).
 *  - 「전체」: 모든 학원에 공개된 것. 기본은 지금 화면 언어로 만든 것이고, 「전체 언어」를 켜면 다 보인다.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import i18n from "i18n";
import { DEFAULT_LOCALE, isSupportedLocale } from "i18n/locale";
import useTemplateAPI from "hooks/useTemplateAPI";
import { TPickerTab, TTemplate, TTemplateKind } from "types/template";

/** 지금 화면 언어. 서버가 아는 언어만 보낸다 */
const screenLocale = () =>
  isSupportedLocale(i18n.language) ? i18n.language : DEFAULT_LOCALE;

export default function useTemplateList(
  kinds: readonly TTemplateKind[],
  reloadKey = 0,
) {
  // 부르는 쪽이 그릴 때마다 새 배열을 줘도 같은 종류들이면 다시 읽지 않는다
  const kindsKey = kinds.join(",");
  const TemplateAPI = useTemplateAPI();
  /** null이면 불러오는 중 */
  const [templates, setTemplates] = useState<TTemplate[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [tab, setTab] = useState<TPickerTab>("school");
  const [allLocales, setAllLocales] = useState(false);
  const alive = useRef(true);
  const loadTurn = useRef(0);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const load = useCallback(async () => {
    setLoadFailed(false);
    setTemplates(null);
    // 종류·범위를 바꾼 뒤에 늦게 온 앞의 답은 버린다
    const turn = ++loadTurn.current;
    const current = () => alive.current && turn === loadTurn.current;
    const kind = kindsKey.split(",") as TTemplateKind[];
    try {
      const { templates: found } = await TemplateAPI.RTemplates({
        query:
          tab === "global"
            ? {
                kind,
                scope: "global",
                locale: allLocales ? undefined : screenLocale(),
              }
            : { kind, scope: ["private", "school"] },
      });
      if (current()) setTemplates(found);
    } catch (err) {
      if (!current()) return;
      setTemplates([]);
      setLoadFailed(true);
    }
  }, [TemplateAPI, kindsKey, tab, allLocales]);

  useEffect(() => {
    load();
  }, [load, reloadKey]);

  /** 목록의 한 줄을 바꾸거나(같은 _id) 뺀다(null) */
  const replace = useCallback(
    (templateId: string, next: TTemplate | null) =>
      setTemplates((prev) =>
        (prev || []).flatMap((one) =>
          one._id !== templateId ? [one] : next ? [{ ...one, ...next }] : [],
        ),
      ),
    [],
  );

  return {
    templates,
    loadFailed,
    load,
    replace,
    tab,
    setTab,
    allLocales,
    setAllLocales,
  };
}
