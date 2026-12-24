/**
 * 이벤트 예약의 조건. 보드·양식은 양식 이벤트(결재 요청·제출·게시)에만, 보낸 사람은 1:1 메시지에만 적용된다.
 * 화면에 보이지 않는 선택이 조건에 남으면 예약이 조용히 멈추므로, 남은 선택 수를 알리고 뺄 수 있게 한다.
 */

import i18n from "i18n";
import { countKey } from "i18n/countKey";
import { useEffect, useState } from "react";
import style from "style/pages/settings/settings.module.scss";
import useAPIv2 from "hooks/useAPIv2";

type Option = { _id: string; label: string };
type FormOption = Option & { board: string };

export type TRoutineFilterValue = {
  boardIds: string[];
  formIds: string[];
  senderIds: string[];
};

type Props = {
  seasonId: string;
  schoolId: string;
  types: string[];
  value: TRoutineFilterValue;
  onChange: (patch: Partial<TRoutineFilterValue>) => void;
};

/** 보드·양식 조건이 적용되는 이벤트. 서버의 판정과 같게 둔다. */
export const BOARD_EVENT_TYPES = [
  "approval_requested",
  "form_submitted",
  "form_posted",
];

const toggleId = (ids: string[], id: string) =>
  ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id];

const Checks = (props: {
  /** 묶음 이름. caption 이 없으면 화면에는 보이지 않는다. */
  name: string;
  caption?: string;
  /** 남은 선택을 알릴 때 고르는 문장(보드·양식·보낸 사람) */
  kind: "board" | "form" | "sender";
  options: Option[];
  /** 목록을 다 읽었을 때만 보이지 않는 선택을 센다. 읽는 중이나 실패에는 세지 않는다. */
  complete: boolean;
  selected: string[];
  onChange: (ids: string[]) => void;
}) => {
  const { name, caption, kind, options, complete, selected, onChange } = props;
  const hidden = complete
    ? selected.filter((id) => !options.some((option) => option._id === id))
    : [];
  if (!options.length && !hidden.length) return null;
  return (
    <div role="group" aria-label={name}>
      {caption ? <p className={style.routine_help}>{caption}</p> : null}
      <div className={style.weekday_row}>
        {options.map((option) => (
          <label key={option._id}>
            <input
              type="checkbox"
              checked={selected.includes(option._id)}
              onChange={() => onChange(toggleId(selected, option._id))}
            />
            {option.label}
          </label>
        ))}
      </div>
      {hidden.length ? (
        <div className={style.routine_actions}>
          <p className={style.routine_help}>
            {i18n.t(countKey(`settings:routine.filter.hidden.${kind}` as const, hidden.length), { n: hidden.length })}
          </p>
          <button
            type="button"
            onClick={() =>
              onChange(selected.filter((id) => !hidden.includes(id)))
            }
          >
            {i18n.t(`settings:routine.filter.remove.${kind}` as const)}
          </button>
        </div>
      ) : null}
    </div>
  );
};

const RoutineEventFilters = (props: Props) => {
  const { seasonId, schoolId, types, value, onChange } = props;
  const { BoardAPI, AltFormAPI, ChatAPI } = useAPIv2();
  const [boards, setBoards] = useState<Option[] | null>(null);
  const [boardsFailed, setBoardsFailed] = useState(false);
  const [forms, setForms] = useState<{
    list: FormOption[];
    complete: boolean;
  } | null>(null);
  const [senderQuery, setSenderQuery] = useState("");
  const [senderHits, setSenderHits] = useState<Option[]>([]);
  const [senderNames, setSenderNames] = useState<Record<string, string>>({});
  const [senderSearched, setSenderSearched] = useState(false);
  const usesBoards = types.some((type) => BOARD_EVENT_TYPES.includes(type));
  const usesSenders = types.includes("dm_received");
  const boardKey = value.boardIds.join(",");

  useEffect(() => {
    if (!usesBoards || !schoolId) return;
    let cancelled = false;
    BoardAPI.RBoards({ query: { school: schoolId, season: seasonId } })
      .then((data) => {
        if (cancelled) return;
        setBoardsFailed(false);
        setBoards(
          (data.boards || []).map((board) => ({
            _id: board._id,
            label: board.name || i18n.t("settings:routine.filter.name.board"),
          })),
        );
      })
      .catch(() => {
        if (!cancelled) setBoardsFailed(true);
      });
    return () => {
      cancelled = true;
    };
    // API 함수는 렌더마다 새로 만들어지므로 값만 본다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usesBoards, schoolId, seasonId]);

  useEffect(() => {
    if (!usesBoards) return;
    let cancelled = false;
    // 읽는 동안 앞의 목록은 두되, 보이지 않는 선택은 다 읽은 뒤에만 센다.
    setForms((prev) => (prev ? { ...prev, complete: false } : null));
    const boardIds = boardKey ? boardKey.split(",") : [];
    Promise.all(
      boardIds.map((board) =>
        AltFormAPI.RAltForms({ query: { board } })
          .then((data) =>
            (data.forms || []).map((item) => ({
              _id: item._id,
              label: item.title || i18n.t("settings:routine.filter.name.form"),
              board,
            })),
          )
          .catch(() => null),
      ),
    ).then((groups) => {
      if (cancelled) return;
      setForms({
        list: groups.flatMap((group) => group || []),
        complete: groups.every((group) => group !== null),
      });
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usesBoards, boardKey]);

  useEffect(() => {
    if (!usesSenders) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      ChatAPI.RChatUsers({ query: { q: senderQuery, seasonId } })
        .then((data) => {
          if (cancelled) return;
          const hits = (data.users || []).map((person) => ({
            _id: person._id,
            label: person.userName || person.userId,
          }));
          setSenderHits(hits);
          setSenderSearched(true);
          setSenderNames((prev) => ({
            ...prev,
            ...Object.fromEntries(hits.map((hit) => [hit._id, hit.label])),
          }));
        })
        .catch(() => {
          if (!cancelled) setSenderHits([]);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usesSenders, seasonId, senderQuery]);

  /** 보드를 빼면 그 보드의 양식 선택도 함께 뺀다. 남겨 두면 어떤 이벤트도 걸리지 않는다. */
  const changeBoards = (boardIds: string[]) => {
    const dropped = value.boardIds.filter((id) => !boardIds.includes(id));
    const gone = new Set(
      (forms?.list || [])
        .filter((item) => dropped.includes(item.board))
        .map((item) => item._id),
    );
    onChange({
      boardIds,
      formIds: value.formIds.filter((id) => !gone.has(id)),
    });
  };

  // 검색어를 바꿔도 이미 고른 사람은 계속 보이게 한다.
  const senderOptions: Option[] = [
    ...value.senderIds
      .filter((id) => senderNames[id])
      .map((id) => ({ _id: id, label: senderNames[id] })),
    ...senderHits.filter((hit) => !value.senderIds.includes(hit._id)),
  ];

  return (
    <>
      {usesBoards && boardsFailed ? (
        <p className={style.routine_help}>{i18n.t("settings:routine.filter.boardsFailed")}</p>
      ) : null}
      {usesBoards && boards ? (
        <Checks
          name={i18n.t("settings:routine.filter.name.board")}
          caption={i18n.t("settings:routine.filter.boardCaption")}
          kind="board"
          options={boards}
          complete
          selected={value.boardIds}
          onChange={changeBoards}
        />
      ) : null}
      {usesBoards && forms ? (
        <Checks
          name={i18n.t("settings:routine.filter.name.form")}
          caption={i18n.t("settings:routine.filter.formCaption")}
          kind="form"
          options={forms.list.filter((item) =>
            value.boardIds.includes(item.board),
          )}
          complete={forms.complete}
          selected={value.formIds}
          onChange={(formIds) => onChange({ formIds })}
        />
      ) : null}
      {usesSenders ? (
        <>
          <label className={style.routine_label}>
            {i18n.t("settings:routine.filter.senderCaption")}
            <input
              value={senderQuery}
              onChange={(e) => setSenderQuery(e.target.value)}
              placeholder={i18n.t("settings:routine.filter.senderPlaceholder")}
            />
          </label>
          <Checks
            name={i18n.t("settings:routine.filter.name.sender")}
            kind="sender"
            options={senderOptions}
            complete={senderSearched}
            selected={value.senderIds}
            onChange={(senderIds) => onChange({ senderIds })}
          />
        </>
      ) : null}
    </>
  );
};

export default RoutineEventFilters;
