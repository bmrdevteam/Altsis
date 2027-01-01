/** 「기록에 넣기」 창의 자료: 응답마다 학생을 찾고, 그 학생의 지금 기록을 읽고, 새 줄을 저장한다. */
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "contexts/authContext";
import { alertErrorText } from "hooks/_message";
import useAPIv2 from "hooks/useAPIv2";
import type { TAltForm } from "types/altForm";
import type { TAltSheetRow } from "types/altSheet";
import type { TRegistration } from "types/registrations";
import type { TSchoolFormArchiveItem } from "types/schools";
import { addedRow, hasRow, studentOf, TCells } from "./recordRows";

/** 한 학생의 지금 기록. error는 볼 수 없는 학생(담당이 아님 등) */
type TLoaded = {
  archiveId?: string;
  rows: Record<string, any>[];
  error?: string;
};
export type TEntry = {
  row: TAltSheetRow;
  student?: TRegistration;
  /** 응답으로 학생을 알 수 없어 창에서 고르는 줄. 넣기 전까지 바꿀 수 있다 */
  asks: boolean;
  loaded?: TLoaded;
  /** 이미 넣은 응답 */ done: boolean;
  error?: string;
};

/** 한 번에 읽는 학생 수 */
const READ_AT_ONCE = 6;

const useRecordRows = (
  form: TAltForm,
  rows: TAltSheetRow[] | null,
  item?: TSchoolFormArchiveItem,
) => {
  const { RegistrationAPI, ArchiveAPI } = useAPIv2();
  const { currentSeason } = useAuth();
  const seasonId = currentSeason?._id;
  const label = item?.label;
  const [students, setStudents] = useState<TRegistration[] | null>(null);
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState<Record<string, TLoaded>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!seasonId) return;
    let alive = true;
    RegistrationAPI.RRegistrations({
      query: { season: seasonId, role: "student" },
    })
      .then(({ registrations }) => alive && setStudents(registrations))
      .catch(() => alive && setStudents([]));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 학기가 바뀔 때만 다시 읽는다
  }, [seasonId]);

  const people = useMemo(
    () =>
      (rows ?? []).map((row) => {
        const known = studentOf(form, row, students ?? []);
        return {
          row,
          asks: !known,
          student:
            known ?? students?.find((one) => one._id === chosen[row._id]),
        };
      }),
    [rows, students, chosen, form],
  );

  const wanted = Array.from(
    new Set(people.map(({ student }) => student?._id).filter(Boolean)),
  ).join(",");
  // 항목이나 학생이 바뀌면 그 학생들의 지금 기록을 읽는다
  useEffect(() => {
    if (!label) return;
    let alive = true;
    setLoaded({});
    setErrors({});
    const read = async (registration: string): Promise<[string, TLoaded]> => {
      try {
        const { archive } = await ArchiveAPI.RArchiveByRegistration({
          query: { registration, label },
        });
        const saved = archive.data?.[label];
        return [
          registration,
          { archiveId: archive._id, rows: Array.isArray(saved) ? saved : [] },
        ];
      } catch (err) {
        return [registration, { rows: [], error: alertErrorText(err) }];
      }
    };
    (async () => {
      const ids = wanted.split(",").filter(Boolean);
      for (let i = 0; alive && i < ids.length; i += READ_AT_ONCE) {
        const got = await Promise.all(ids.slice(i, i + READ_AT_ONCE).map(read));
        if (alive)
          setLoaded((prev) => ({ ...prev, ...Object.fromEntries(got) }));
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 학생 묶음과 항목이 바뀔 때만 다시 읽는다
  }, [wanted, label]);

  const entries: TEntry[] = people.map(({ row, asks, student }) => {
    const mine = student && loaded[student._id];
    return {
      row,
      asks,
      student,
      loaded: mine,
      done: hasRow(mine?.rows, row._id),
      error: mine?.error ?? errors[row._id],
    };
  });

  /** 차례로 넣는다. 한 학생이 실패해도 나머지는 넣고, 못 넣은 줄에 까닭을 적는다 */
  const save = async (targets: { entry: TEntry; cells: TCells }[]) => {
    if (!item) return;
    setErrors({});
    for (const { entry, cells } of targets) {
      const { row, student, loaded: mine } = entry;
      if (!student || !mine?.archiveId) continue;
      try {
        const { archive } = await ArchiveAPI.UArchiveByRegistration({
          params: { _id: mine.archiveId },
          data: {
            label: item.label,
            registration: student._id,
            changes: {
              edited: [],
              added: [addedRow(item, row._id, cells)],
              removed: [],
            },
          },
        });
        const saved = archive.data?.[item.label];
        setLoaded((prev) => ({
          ...prev,
          [student._id]: { ...mine, rows: Array.isArray(saved) ? saved : [] },
        }));
      } catch (err) {
        setErrors((prev) => ({ ...prev, [row._id]: alertErrorText(err) }));
      }
    }
  };

  const ready =
    !!rows &&
    !!students &&
    entries.every(({ student, loaded: mine }) => !student || !!mine);
  return {
    entries,
    students: students ?? [],
    ready,
    save,
    choose: (rowId: string, registration: string) =>
      setChosen((prev) => ({ ...prev, [rowId]: registration })),
  };
};

export default useRecordRows;
