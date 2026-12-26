/** 올리려는 파일과 같은 이름이 있을 때 하나씩 묻는다. 나머지도 똑같이 할 수 있다. */
import { useState } from "react";
import i18n from "i18n";
import { countKey } from "i18n/countKey";
import { TDriveSameName, TDriveTarget } from "types/drive";
import Choice from "./Choice";
import DriveDialog, { DialogButtons } from "./DriveDialog";
import { TUploadWay } from "./uploadQueue";
import style from "./drive.module.scss";

type TAnswer = "version" | "both" | "skip";
/** 폴더째 올리면 파일마다 넣을 곳이 다르다 */
type TPlaced = { file: File; to: TDriveTarget };
export type TAsked = TPlaced & { same: TDriveSameName };
export type TAnswered = TPlaced & { way: TUploadWay };

type Props = { asked: TAsked[]; onDone: (answered: TAnswered[]) => void; onClose: () => void };

/** 고른 답을 업로드 방법으로. 새 버전으로 올릴 수 없는 파일은 둘 다 둔다. */
export const wayOf = ({ same, ...placed }: TAsked, answer: TAnswer): TAnswered[] => {
  if (answer === "skip") return [];
  return answer === "version" && same.canVersion
    ? [{ ...placed, way: { kind: "version", id: same.id } }]
    : [{ ...placed, way: { kind: "new", keepBoth: true } }];
};

const SameNameDialog = ({ asked, onDone, onClose }: Props) => {
  const [at, setAt] = useState(0);
  const [answered, setAnswered] = useState<TAnswered[]>([]);
  const [picked, setPicked] = useState<TAnswer | null>(null);
  const [all, setAll] = useState(false);
  const now = asked[at];
  const rest = asked.length - at - 1;
  const answer: TAnswer = picked && (picked !== "version" || now.same.canVersion) ? picked : "both";

  const next = () => {
    const covered = all ? asked.slice(at) : [now];
    const result = [...answered, ...covered.flatMap((one) => wayOf(one, answer))];
    if (all || !rest) {
      onDone(result);
      return;
    }
    setAnswered(result);
    setAt(at + 1);
  };

  const choice = (key: TAnswer, label: string, desc: string) => (
    <Choice name="drive-same" label={label} desc={desc} checked={answer === key} onPick={() => setPicked(key)} />
  );

  return (
    <DriveDialog
      title={i18n.t("boards:drive.same.title")}
      onClose={onClose}
      footer={
        <DialogButtons
          go={i18n.t(all || !rest ? "boards:drive.same.go" : "boards:drive.same.next")}
          onGo={next}
          onCancel={onClose}
        />
      }
    >
      <p className={style.dialogSubject}>{now.same.name}</p>
      <div className={style.choices} role="radiogroup" aria-label={i18n.t("boards:drive.same.title")}>
        {choice("both", i18n.t("boards:drive.same.both"), i18n.t("boards:drive.same.bothDesc"))}
        {now.same.canVersion &&
          choice("version", i18n.t("boards:drive.same.version"), i18n.t("boards:drive.same.versionDesc"))}
        {choice("skip", i18n.t("boards:drive.same.skip"), i18n.t("boards:drive.same.skipDesc"))}
      </div>
      {rest > 0 && (
        <label className={style.check}>
          <input type="checkbox" checked={all} onChange={(event) => setAll(event.target.checked)} />
          {i18n.t(`boards:${countKey("drive.same.all", rest)}`, { n: rest })}
        </label>
      )}
    </DriveDialog>
  );
};

export default SameNameDialog;
