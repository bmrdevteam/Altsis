/**
 * @file Schools Pid Page Tab Item - Setting
 *
 * @author seedlessapple <luminousseedlessapple@gmail.com>
 *
 * -------------------------------------------------------
 *
 * IN PRODUCTION
 *
 * -------------------------------------------------------
 *
 * IN MAINTENANCE
 *
 * -------------------------------------------------------
 *
 * IN DEVELOPMENT
 *
 * -------------------------------------------------------
 *
 * DEPRECATED
 *
 * -------------------------------------------------------
 *
 * NOTES
 *
 * @version 1.0
 *
 */

import i18n from "i18n";
import React from "react";
import Divider from "../../../../components/divider/Divider";
import ToggleSwitch from "../../../../components/toggleSwitch/ToggleSwitch";

type Props = {};

const Setting = (props: Props) => {
  return (
    <div>
      <div style={{ height: "24px" }}></div>
      <div style={{ display: "flex", gap: "24px", maxWidth: "500px" }}>
        <div style={{ flex: "1 1 0" }}>
          <div style={{ fontWeight: 500 }}>{i18n.t("admin:schools.setting.nameOnly")}</div>
          <div style={{ fontSize: "12px", padding: "4px 0" }}>{i18n.t("admin:schools.setting.nameOnlyDesc")}</div>
        </div>
        <div>
          <ToggleSwitch ariaLabel={i18n.t("admin:schools.setting.nameOnly")} />
        </div>
      </div>
      <Divider />
ƒ
      <div style={{ display: "flex", gap: "24px", maxWidth: "500px" }}>
        <div style={{ flex: "1 1 0" }}>
          <div style={{ fontWeight: 500 }}>dma</div>
          <div style={{ fontSize: "12px", padding: "4px 0" }}>
            a quite log destcription asd afdqwegty etr hewr gh2 er grew r
            qsdfqwrgk kjlakd jskadjf alkj qwlkjv sakjfaqwjgwbfvkqknw qwdf
          </div>
        </div>
        <div>
          <ToggleSwitch ariaLabel="dma" defaultChecked />
        </div>
      </div>
      <Divider />
      <div style={{ display: "flex", gap: "24px", maxWidth: "500px" }}>
        <div style={{ flex: "1 1 0" }}>
          <div style={{ fontWeight: 500 }}>{i18n.t("admin:schools.setting.dup")}</div>
          <div style={{ fontSize: "12px", padding: "4px 0" }}>{i18n.t("admin:schools.setting.dupDesc")}</div>
        </div>
        <div>
          <ToggleSwitch ariaLabel={i18n.t("admin:schools.setting.dup")} />
        </div>
      </div>
    </div>
  );
};

export default Setting;
