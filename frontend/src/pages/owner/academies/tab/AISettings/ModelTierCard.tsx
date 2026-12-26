/**
 * 기본 모델과 고급 모델을 정하는 카드. 학원 플랜(자체 키)과 소유자 기본 설정(기본 키)이 함께 쓴다.
 * 기본 모델을 고르는 칸은 화면마다 달라 children으로 받고, 고급 모델은 서버가 준 후보에서 고른다(backend constants/aiUpperModels.js).
 * Alt 배수는 이 관리자 화면에만 보인다. Alter 입력창에는 보이지 않는다.
 */
import i18n from "i18n";
import { ReactNode, useEffect, useState } from "react";
import Button from "components/button/Button";
import useDatabase from "hooks/useDatabase";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { TAiModelInfo, TUpperModelSetting } from "types/aiModels";
import style from "./Index.module.scss";

const NONE = "none";
const withRate = ({ name, rate }: TAiModelInfo) => i18n.t("owner:ai.upper.withRate", { name, rate });

type Props = {
  /** 설정을 읽고 저장하는 주소 */
  location: string;
  /** 저장된 제공자·모델. 바뀌면 후보를 다시 읽는다. 키가 없으면 빈 글 */
  savedBase: string;
  children?: ReactNode;
};

const ModelTierCard = ({ location, savedBase, children }: Props) => {
  const database = useDatabase();
  const [setting, setSetting] = useState<TUpperModelSetting | null>(null);
  const [picked, setPicked] = useState(NONE);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  const apply = (next: TUpperModelSetting) => {
    setSetting(next);
    setPicked(next.selected);
  };

  useEffect(() => {
    let cancelled = false;
    setSetting(null);
    setFailed(false);
    if (savedBase) {
      database
        .R({ location })
        .then((next: TUpperModelSetting) => {
          if (!cancelled) apply(next);
        })
        .catch(() => {
          if (!cancelled) setFailed(true);
        });
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location, savedBase]);

  const onSave = async () => {
    setSaving(true);
    try {
      apply(await database.U({ location, data: { selected: picked } }));
      alert(i18n.t("owner:saved"));
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={style.card}>
      <h4 className={style.tierTitle}>{i18n.t("alter:quality.base")}</h4>
      <p className={style.tierDesc}>
        {i18n.t("owner:ai.upper.baseDesc")}
        {setting && ` ${i18n.t("owner:ai.upper.current", { model: withRate(setting.base) })}`}
      </p>
      {children}
      {savedBase && (
        <>
          <h4 className={`${style.tierTitle} ${style.tierNext}`}>{i18n.t("alter:quality.upper")}</h4>
          <p className={style.tierDesc}>{i18n.t("owner:ai.upper.desc")}</p>
          {failed && (
            <p className={style.tierDesc} role="alert">
              {i18n.t("owner:ai.upper.failed")}
            </p>
          )}
          {!failed && !setting && <p className={style.tierDesc}>{i18n.t("owner:loading")}</p>}
          {setting && !setting.choices.length && <p className={style.tierDesc}>{i18n.t("owner:ai.upper.empty")}</p>}
          {setting && setting.choices.length > 0 && (
            <div className={style.modelRow}>
              <select
                className={style.modelSelect}
                aria-label={i18n.t("alter:quality.upper")}
                value={picked}
                onChange={(e) => setPicked(e.target.value)}
              >
                <option value={NONE}>{i18n.t("owner:ai.upper.none")}</option>
                {setting.choices.map((one) => (
                  <option key={one.model} value={one.model}>
                    {withRate(one)}
                  </option>
                ))}
              </select>
              <Button type="solid" onClick={onSave} disabled={saving}>
                {i18n.t("owner:action.save")}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default ModelTierCard;
