/**
 * @file User Edit Popup Index - Index
 *
 * @author jessie129j <jessie129j@gmail.com>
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

// components
import i18n from "i18n";
import Popup from "components/popup/Popup";
import Tab from "components/tab/Tab";

import Basic from "./tab/Basic";
import Schools from "./tab/Schools";
import Auth from "./tab/Auth";

type Props = {
  user: any;
  setUser: React.Dispatch<any>;
  setPopupAcitve: React.Dispatch<React.SetStateAction<boolean>>;
};

function Index(props: Props) {
  return (
    <Popup
      closeBtn
      setState={props.setPopupAcitve}
      title={`${props.user.userName}(${props.user.userId})`}
      style={{ maxWidth: "720px", width: "100%" }}
      contentScroll
      steady
    >
      <Tab
        dontUsePaths
        items={[
          { key: "basic", label: i18n.t("admin:users.edit.tabBasic"), element: <Basic user={props.user} setUser={props.setUser} /> },
          { key: "schools", label: i18n.t("admin:c.schools"), element: <Schools user={props.user} setUser={props.setUser} /> },
          { key: "login", label: i18n.t("admin:users.edit.tabLogin"), element: <Auth user={props.user} setUser={props.setUser} /> },
        ]}
        align={"flex-start"}
      />
    </Popup>
  );
}

export default Index;
