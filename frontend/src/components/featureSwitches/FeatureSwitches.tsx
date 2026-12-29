/**
 * 기능을 켜고 끄는 줄 묶음. 소유자의 아카데미 화면과 관리자의 학교 화면이 함께 쓴다.
 * 누르면 바로 바뀌고, 위에 뜨는 「되돌리기」로 물린다. 되돌려도 원래대로 되지 않는 끄기만 먼저 묻는다(confirmOff).
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ALERT_ERROR } from "hooks/useAPIv2";
import Panel, { SwitchRow, Tone } from "components/panel/Panel";
import useUndoToast from "components/undoToast/useUndoToast";

export type FeatureSwitch = {
  key: string;
  label: string;
  icon: string;
  tone: Tone;
  on: boolean;
  /** 켤 수 없는 까닭. 줄 아래 작은 글로 보인다 */
  blocked?: string;
  /** 끄면 되돌리기로 원래대로 되지 않는 기능: 끄기 전에 묻는 말 */
  confirmOff?: string;
  save: (next: boolean) => Promise<unknown>;
  onOpen?: () => void;
};

const FeatureSwitches = ({ features }: { features: readonly FeatureSwitch[] }) => {
  const { t } = useTranslation("common");
  const { show, toast } = useUndoToast();
  const [busy, setBusy] = useState<string | null>(null);

  const change = async (feature: FeatureSwitch, next: boolean, undoable: boolean) => {
    setBusy(feature.key);
    try {
      await feature.save(next);
      show(
        t(next ? "feature.on" : "feature.off", { name: feature.label }),
        undoable ? () => void change(feature, !next, false) : undefined
      );
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(null);
    }
  };

  const toggle = (feature: FeatureSwitch, next: boolean) => {
    const lossy = !next && !!feature.confirmOff;
    if (lossy && !window.confirm(feature.confirmOff)) return;
    void change(feature, next, !lossy);
  };

  return (
    <>
      <Panel>
        {features.map((feature) => (
          <SwitchRow
            key={feature.key}
            icon={feature.icon}
            tone={feature.tone}
            label={feature.label}
            hint={feature.blocked}
            checked={feature.on}
            disabled={busy !== null || (!!feature.blocked && !feature.on)}
            onChange={(next) => toggle(feature, next)}
            onOpen={feature.onOpen}
            reserveOpen={features.some((one) => one.onOpen)}
            openLabel={t("feature.open", { name: feature.label })}
          />
        ))}
      </Panel>
      {toast}
    </>
  );
};

export default FeatureSwitches;
