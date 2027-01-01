import i18n from "i18n";
import { useAuth } from "contexts/authContext";

import Select from "components/select/Select";
import Svg from "assets/svg/Svg";
import CommandPalette from "components/commandPalette/CommandPalette";
import useCommandPalette from "components/commandPalette/useCommandPalette";
import style from "./navbar.module.scss";

import Notification from "./Notification";
import Chat from "./Chat";
import Alter from "./Alter";
import useNavbarPanel from "./useNavbarPanel";

type Props = { title?: string };

const Navbar = (props: Props) => {
  const { currentUser, currentRegistration, changeRegistration, currentSchool } =
    useAuth();
  const { isOpen, open, close } = useCommandPalette();
  useNavbarPanel("search", isOpen, () => close());

  const isMac =
    typeof navigator !== "undefined" && /Mac/.test(navigator.userAgent);

  return (
    <div className={style.navbar_container} data-alter-skip>
      {props.title && <div className={style.title}>{props.title}</div>}

      <button
        type="button"
        className={style.search_trigger}
        onClick={open}
        aria-label={i18n.t("common:util.search")}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
      >
        <Svg type="search" />
        <span className={style.search_placeholder}>{i18n.t("common:util.search")}</span>
        <span className={style.search_shortcut}>{isMac ? "⌘K" : "Ctrl+K"}</span>
      </button>

      {(() => {
        const seasonOptions =
          currentUser?.registrations
            ?.filter(
              (registration) =>
                String(registration.school) === String(currentSchool?._id)
            )
            .map((value: any) => ({
              text: `${value.year} ${value.term}`,
              value: value._id,
            })) ?? [];
        if (seasonOptions.length === 0) return null;
        return (
          <div className={style.menu_item}>
            <Select
              appearence="flat"
              options={seasonOptions}
              selectedValue={currentRegistration?._id}
              onChange={(value: any) => {
                changeRegistration(value);
              }}
            />
          </div>
        );
      })()}
      <div className={style.controls}>
        <Notification />
        <Chat />
        <Alter />
      </div>

      {isOpen && <CommandPalette onClose={close} />}
    </div>
  );
};

export default Navbar;
