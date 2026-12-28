import { useCallback, useState } from "react";

type TRow = { _id: string };

/**
 * 표에서 고른 줄. 고른 것을 _id로 한곳에 두고 표에 돌려주므로, 화면의 체크와 실제로 고른 것이 갈리지 않는다.
 * (표는 자료가 새로 오면 체크를 비운다. 고른 것을 ref에 따로 두면 비어 보이는데도 앞서 고른 사람이 남았다.)
 */
const useCheckedRows = () => {
  const [checked, setChecked] = useState<ReadonlySet<string>>(() => new Set());
  return {
    /** 표에 넘길 줄. 고른 줄에는 체크가 있다 */
    withChecks: <T extends TRow>(rows: T[]) => rows.map((row) => ({ ...row, tableRowChecked: checked.has(row._id) })),
    /** 표의 onChange */
    onChange: useCallback((rows: any[]) => setChecked(new Set(rows.filter((row) => row.tableRowChecked).map((row) => row._id))), []),
    /** 이 목록에서 고른 것. 지워져 목록에 없는 것은 들지 않는다 */
    pickedOf: <T extends TRow>(rows: T[]) => rows.filter((row) => checked.has(row._id)),
    clear: useCallback(() => setChecked(new Set()), []),
  };
};

export default useCheckedRows;
