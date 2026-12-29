/** Altsis 첫 페이지와 도입에 보일 홈페이지: 짧은 주소로 고르고, 고칠 바탕이 되는 처음 파일을 받는다. */
import i18n from "i18n";
import { FormEvent, useEffect, useState } from "react";
import Panel, { PanelButton, PanelRow, panelStyle } from "components/panel/Panel";
import { ALERT_ERROR } from "hooks/useAPIv2";
import usePlatformFrontAPI, { TPlatformFront } from "hooks/usePlatformFrontAPI";
import { builtInSite, FRONT_SLOTS, TFrontSlot } from "pages/altsis/frontSite";

const SlotRow = ({ slot, front, onSaved }: { slot: TFrontSlot; front: TPlatformFront; onSaved: (next: TPlatformFront) => void }) => {
  const { UPlatformFront } = usePlatformFrontAPI();
  const saved = front[slot];
  const [address, setAddress] = useState(saved.address);
  const [busy, setBusy] = useState(false);
  const name = i18n.t(`owner:platform.front.${slot}`);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const next = await UPlatformFront(slot, address.trim());
      onSaved(next);
      setAddress(next[slot].address);
      alert(i18n.t("owner:saved"));
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save}>
      <PanelRow label={name} htmlFor={`front-${slot}`} hint={saved.address && !saved.open ? i18n.t("owner:platform.front.closed") : undefined} wide>
        <input id={`front-${slot}`} className={panelStyle.input} placeholder={i18n.t("owner:platform.front.placeholder")} value={address} onChange={(event) => setAddress(event.target.value)} />
        <PanelButton type="submit" disabled={busy || address.trim() === saved.address}>
          {i18n.t("owner:action.save")}
        </PanelButton>
      </PanelRow>
    </form>
  );
};

const PlatformFrontSection = () => {
  const { RPlatformFront } = usePlatformFrontAPI();
  const [front, setFront] = useState<TPlatformFront | null>(null);

  useEffect(() => {
    let left = false;
    RPlatformFront()
      .then((read) => !left && setFront(read))
      .catch((err) => !left && ALERT_ERROR(err));
    return () => {
      left = true;
    };
  }, [RPlatformFront]);

  if (!front) return null;
  return (
    <Panel title={i18n.t("owner:platform.front.title")}>
      {FRONT_SLOTS.map((slot) => (
        <SlotRow key={slot} slot={slot} front={front} onSaved={setFront} />
      ))}
      <PanelRow label={i18n.t("owner:platform.front.files")} hint={i18n.t("owner:platform.front.hint")} wide>
        {FRONT_SLOTS.map((slot) => (
          <a key={slot} className={panelStyle.button} href={builtInSite(slot)} download={`altsis-${slot}.html`}>
            {i18n.t(`owner:platform.front.${slot}`)}
          </a>
        ))}
      </PanelRow>
    </Panel>
  );
};

export default PlatformFrontSection;
