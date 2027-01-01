import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import useAPIv2 from "hooks/useAPIv2";
import i18n from "i18n";
import type { TAltForm, TAltFormField } from "types/altForm";
import { dayKeyBriefLabel, isDayKey } from "./formDates";
import {
  dupValueFilled,
  freeDupChoiceHint,
  freeDupChoiceItems,
  isFreeDupChoiceField,
  shouldClearFreeDupValue,
  siblingDupFields,
  type TFreeDupListState,
} from "./freeDupOptions";
import { seatChoicesFor, withMySlot } from "./preRegOptions";
import type { TSeat } from "./SeatBadge";
import type { TSeatItem } from "./SignupChoice";
import { signupRuleOf } from "./signupRule";
import type { TSlotCombo } from "./slotValues";

type TAnswers = Record<string, any>;

type Props = {
  form: TAltForm | null;
  data: TAnswers;
  setData: Dispatch<SetStateAction<TAnswers>>;
  setErrors: Dispatch<SetStateAction<Record<string, string>>>;
  /** 지금 답을 고칠 수 있는지. 아니면 자리를 세지 않는다. */
  editable: boolean;
  /** 고치고 있는 내 응답(임시 저장본은 자리를 잡지 않으므로 뺀다) */
  mine: { _id: string; data: TAnswers } | null;
};

export type TSeatNotice = { title: string; hint: string };
export type TSeatChoice = { items: TSeatItem[]; hint: string };

/** 「정한 자리」에서 만들어 둔 값을 그대로 고르는 문항. 다중 선택과 여러 날짜는 제 입력 칸에 자리만 보인다. */
const SLOT_CHOICE_TYPES: TAltFormField["type"][] = ["select", "radio", "date", "time", "text", "number"];
const DATE_TYPES: TAltFormField["type"][] = ["date", "multiDate"];
/** 값마다 자리를 물을 수 있는 문항(서버 services/dupSeats.js와 같다) */
const COUNTED_TYPES: TAltFormField["type"][] = ["select", "radio", "multiSelect", ...DATE_TYPES];
/** 고르는 동안 요청을 모은다. */
const ASK_DELAY = 300;

const PENDING: TFreeDupListState = { ready: false, options: [], failed: false, settled: false };
const NOT_READY: TFreeDupListState = { ...PENDING, settled: true };
const FAILED: TFreeDupListState = { ...NOT_READY, failed: true };

const textOf = (value: unknown): string => (typeof value === "string" && isDayKey(value) ? dayKeyBriefLabel(value) : String(value));
const codeOf = (err: any): string => String(err?.response?.data?.code ?? "");

/** 응답 화면의 자리: 신청 방식에 묶인 문항마다 남은 자리를 읽고, 마감된 값은 비우고, 거절되면 까닭을 알린다. */
const useSignupSeats = ({ form, data, setData, setErrors, editable, mine }: Props) => {
  const { AltSheetRowAPI } = useAPIv2();
  const fields = useMemo(() => form?.fields.filter((field) => field.duplicateCheck?.enabled) ?? [], [form]);
  const rule = useMemo(() => signupRuleOf(form?.fields ?? []), [form]);
  const [lists, setLists] = useState<Record<string, TFreeDupListState>>({});
  const [combos, setCombos] = useState<TSlotCombo[] | null>(null);
  const [slotsFailed, setSlotsFailed] = useState(false);
  const [notice, setNotice] = useState<TSeatNotice | null>(null);
  const [round, setRound] = useState(0);
  const refresh = useCallback(() => setRound((n) => n + 1), []);
  const dataRef = useRef(data);
  dataRef.current = data;
  const formId = form?._id;
  const isSlots = rule.mode === "slots";
  const isFree = fields.length > 0 && !isSlots;
  const excludeRow = editable && mine ? String(mine._id) : "";

  // 정한 자리: 자리 목록을 한 번에 읽는다
  useEffect(() => {
    if (!formId || !isSlots) return;
    let cancelled = false;
    AltSheetRowAPI.RAltSheetRowAvailableCombinations({ query: { form: formId } })
      .then(({ combinations }) => {
        if (cancelled) return;
        setCombos(combinations || []);
        setSlotsFailed(false);
      })
      .catch(() => !cancelled && setSlotsFailed(true));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- API 객체는 그릴 때마다 새로 만들어진다
  }, [formId, isSlots, round]);

  // 선착순·자리 예약: 함께 묶인 답이 바뀔 때만 문항마다 다시 센다
  const asked = useMemo(() => (isFree ? fields.filter((field) => COUNTED_TYPES.includes(field.type)) : []), [fields, isFree]);
  const askKey = useMemo(
    () =>
      JSON.stringify(
        asked.map((field) => [
          field._id,
          siblingDupFields(field, fields).map((sibling) => data[sibling._id] ?? null),
          DATE_TYPES.includes(field.type) ? data[field._id] ?? null : null,
        ])
      ),
    [asked, fields, data]
  );
  useEffect(() => {
    if (!formId || !editable || asked.length === 0) return;
    const answers = dataRef.current;
    const isReady = (field: TAltFormField) =>
      siblingDupFields(field, fields).every((sibling) => dupValueFilled(answers[sibling._id])) &&
      (!DATE_TYPES.includes(field.type) || dupValueFilled(answers[field._id]));
    const ready = asked.filter(isReady);
    setLists(Object.fromEntries(asked.map((field) => [field._id, ready.includes(field) ? PENDING : NOT_READY])));
    if (ready.length === 0) return;

    let cancelled = false;
    const values = JSON.stringify(Object.fromEntries(fields.map((field) => [field._id, answers[field._id] ?? null])));
    const ask = async (field: TAltFormField): Promise<[string, TFreeDupListState]> => {
      try {
        const query = { form: formId, field: field._id, values, ...(excludeRow ? { excludeRow } : {}) };
        const { ready: counted, options, left } = await AltSheetRowAPI.RAltSheetRowAvailableOptions({ query });
        return [field._id, { ready: counted, options, left, failed: false, settled: true }];
      } catch {
        return [field._id, FAILED];
      }
    };
    const timer = window.setTimeout(async () => {
      const results = await Promise.all(ready.map(ask));
      if (!cancelled) setLists((now) => ({ ...now, ...Object.fromEntries(results) }));
    }, ASK_DELAY);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 답은 askKey로 듣고 dataRef로 읽는다
  }, [formId, editable, askKey, excludeRow, round]);

  const slotChoices = (field: TAltFormField) => {
    const seats = withMySlot(combos ?? [], rule.fieldIds, mine?.data);
    const choices = seatChoicesFor(field._id, rule.fieldIds, seats, data);
    const order = field.options ?? [];
    const at = (value: string) => (order.includes(value) ? order.indexOf(value) : order.length);
    return choices.sort((a, b) => at(a.value) - at(b.value) || a.value.localeCompare(b.value, undefined, { numeric: true }));
  };

  /** 보기로 고르는 문항이면 보일 값과 안내. 아니면 null(제 입력 칸을 쓴다). */
  const choiceOf = (field: TAltFormField): TSeatChoice | null => {
    if (!field.duplicateCheck?.enabled) return null;
    if (isFree) {
      if (!isFreeDupChoiceField(field, fields)) return null;
      return { items: freeDupChoiceItems(field, fields, data, lists[field._id]), hint: freeDupChoiceHint(field, fields, data, lists[field._id]) };
    }
    if (!SLOT_CHOICE_TYPES.includes(field.type)) return null;
    if (slotsFailed) return { items: [], hint: i18n.t("forms:misc.dup.failed") };
    if (!combos) return { items: [], hint: i18n.t("forms:misc.dup.checking") };
    const items = slotChoices(field).map(({ value, left }) => ({ value, left, disabled: left <= 0 }));
    return { items, hint: items.length ? "" : i18n.t("forms:seat.noSlots") };
  };

  /** 다중 선택과 날짜 문항에서 값마다의 자리. 셀 수 없으면 빈 묶음. */
  const seatsOf = (field: TAltFormField): Record<string, TSeat> => {
    if (!editable || !field.duplicateCheck?.enabled) return {};
    let left: Record<string, number> = {};
    if (isFree) left = lists[field._id]?.left ?? {};
    else if (combos) {
      const picked = field.type === "multiDate" ? [data[field._id] ?? []].flat() : [];
      // 만들어 두지 않은 날짜를 골랐으면 마감으로 보인다
      left = Object.fromEntries([...picked.map((value) => [String(value), 0]), ...slotChoices(field).map((seat) => [seat.value, seat.left])]);
    }
    return Object.fromEntries(Object.entries(left).map(([value, n]) => [value, { left: n, limit: rule.limit }]));
  };

  // 고른 값이 마감됐거나 앞 문항이 바뀌어 맞지 않으면 비운다
  useEffect(() => {
    if (!editable) return;
    const isGone = (field: TAltFormField) => {
      if (isFree) return isFreeDupChoiceField(field, fields) && shouldClearFreeDupValue(field, fields, dataRef.current, lists[field._id]);
      const value = dataRef.current[field._id];
      if (!combos || !SLOT_CHOICE_TYPES.includes(field.type) || !dupValueFilled(value)) return false;
      return !slotChoices(field).some((seat) => seat.value === String(value) && seat.left > 0);
    };
    const gone = fields.filter(isGone).map((field) => field._id);
    if (gone.length === 0) return;
    setData((prev) => (gone.some((id) => dupValueFilled(prev[id])) ? { ...prev, ...Object.fromEntries(gone.map((id) => [id, ""])) } : prev));
    setErrors((prev) => (gone.some((id) => prev[id]) ? Object.fromEntries(Object.entries(prev).filter(([id]) => !gone.includes(id))) : prev));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 자리 목록과 답이 바뀔 때만 다시 본다
  }, [editable, lists, combos, fields, isSlots ? data : null]);

  /** 자리 때문에 거절됐으면 화면에 알리고 자리를 다시 읽는다. 다른 까닭이면 false. */
  const showRejection = (err: unknown): boolean => {
    const code = codeOf(err);
    if (code === "COMBINATION_INCOMPLETE") {
      const what = String((err as any).response.data.params?.fields ?? "");
      setNotice({ title: i18n.t("forms:seat.incomplete", { what }), hint: i18n.t("forms:seat.pickRest") });
      return true;
    }
    if (!/^COMBINATION_(TAKEN|CLOSED|MINE)(_ON)?$/.test(code)) return false;
    const date = (err as any)?.response?.data?.params?.date;
    const what = fields
      .map((field) => (date && field.type === "multiDate" ? date : dataRef.current[field._id]))
      .filter(dupValueFilled)
      .map((value) => [value].flat().map(textOf).join(", "))
      .join(" · ");
    setNotice({ title: i18n.t(code.startsWith("COMBINATION_MINE") ? "forms:seat.mine" : "forms:seat.taken", { what }), hint: i18n.t("forms:seat.pickAnother") });
    return true;
  };

  return { limit: rule.limit, choiceOf, seatsOf, notice, clearNotice: () => setNotice(null), showRejection, refresh };
};

export default useSignupSeats;
