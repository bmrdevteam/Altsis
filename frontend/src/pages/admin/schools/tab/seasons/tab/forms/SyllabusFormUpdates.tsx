import i18n from "i18n";
import { useState } from "react";
import Svg from "assets/svg/Svg";
import Button from "components/button/Button";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { TSyllabusFormUpdates } from "types/seasons";
import style from "./syllabusFormUpdates.module.scss";

type Props = {
  season: string;
  updates: TSyllabusFormUpdates;
  /** 반영한 뒤 학기 양식을 다시 읽는다 */
  onApplied: () => void;
};

/** 계획서를 이미 쓴 학기에, 원본에 더한 칸을 반영한다. 쓴 칸이 빠진 양식은 서버가 목록에 넣지 않는다. */
const SyllabusFormUpdates = ({ season, updates, onApplied }: Props) => {
  const { SeasonAPI } = useAPIv2();
  const [applying, setApplying] = useState(false);

  const apply = async (form: string) => {
    setApplying(true);
    try {
      await SeasonAPI.USeasonFormSyllabus({ params: { _id: season }, data: { form } });
      onApplied();
    } catch (err) {
      ALERT_ERROR(err);
      setApplying(false);
    }
  };

  return (
    <>
      {updates.forms.map((form) => (
        <div key={form._id} className={style.update}>
          <div className={style.text}>
            <div className={style.title}>{form.title}</div>
            {form.added.length > 0 && (
              <ul className={style.cells}>
                {form.added.map((name, index) => (
                  <li key={`${index}-${name}`}>
                    <Svg type="plus" width="14px" height="14px" />
                    {name || i18n.t("admin:seasons.forms.unnamedCell")}
                  </li>
                ))}
              </ul>
            )}
            <div className={style.kept}>
              {i18n.t(
                updates.written === 1
                  ? "admin:seasons.forms.writtenKeptOne"
                  : "admin:seasons.forms.writtenKeptMany",
                { n: updates.written },
              )}
            </div>
          </div>
          <Button disabled={applying} onClick={() => apply(form._id)}>
            {i18n.t(
              form.added.length > 0
                ? "admin:seasons.forms.addCells"
                : "admin:seasons.forms.applyChanges",
            )}
          </Button>
        </div>
      ))}
    </>
  );
};

export default SyllabusFormUpdates;
