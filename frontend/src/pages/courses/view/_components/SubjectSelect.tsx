import Select from "components/select/Select";
import _ from "lodash";
import { useEffect, useState } from "react";

type Props = {
  subjectLabelList: string[];
  subjectDataList: string[][];
  defaultSubject?: string[];
  setSubject: React.Dispatch<React.SetStateAction<string[]>>;
};

/**
 * 교과·과목 고르기. 고른 값만 상태로 두고 선택지는 교과목 자료에서 그릴 때마다 계산한다(#2555).
 * 예전에는 첫 그리기 때 한 번만 선택지를 만들어, 주소로 바로 열거나 새로 고쳐 자료가 늦게 오면 목록이 빈 채로 남았다.
 */
export const subjectOptions = (rows: string[][], picked: string[], level: number) => [
  { text: "", value: "" },
  ...Array.from(
    new Set(rows.filter((row) => picked.slice(0, level).every((v, i) => row[i] === v)).map((row) => row[level]))
  ).map((v) => ({ text: v, value: v })),
];

const SubjectSelect = (props: Props) => {
  const [picked, setPicked] = useState<string[] | null>(null);
  const validDefault =
    !!props.defaultSubject && props.subjectDataList.some((row) => _.isEqual(row, props.defaultSubject));
  const current = picked ?? (validDefault ? props.defaultSubject! : props.subjectLabelList.map(() => ""));
  const currentKey = current.join("\u0000");

  useEffect(() => {
    props.setSubject(props.subjectLabelList.map((_label, i) => current[i] ?? ""));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentKey]);

  return (
    <div style={{ display: "flex", gap: "24px" }} key="subject-select">
      {props.subjectLabelList.map((label: string, idx: number) => {
        // 앞 칸을 고르기 전에는 다음 칸에 선택지가 없다(예전과 같음).
        const options =
          idx === 0 || current[idx - 1]
            ? subjectOptions(props.subjectDataList, current, idx)
            : [{ text: "", value: "" }];
        return (
          <Select
            key={label + current[idx] + options.length}
            appearence="flat"
            label={label}
            required
            onChange={(e: string) => {
              const next = props.subjectLabelList.map((_label, i) => (i < idx ? current[i] ?? "" : ""));
              next[idx] = e;
              setPicked(next);
            }}
            options={options}
            defaultSelectedValue={current[idx] ?? ""}
          />
        );
      })}
    </div>
  );
};

export default SubjectSelect;
