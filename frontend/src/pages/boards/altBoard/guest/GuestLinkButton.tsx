/** 활동 편집 화면의 「계정 없이 받기」 단추. 링크를 열 수 있는 사람에게만 보인다. */
import { useState } from "react";
import i18n from "i18n";
import FormIcon from "pages/boards/altBoard/FormIcon";
import useCanGuest from "components/share/useCanGuest";
import GuestLinkDialog from "./GuestLinkDialog";

const GuestLinkButton = ({ formId, className }: { formId: string; className?: string }) => {
  const canGuest = useCanGuest();
  const [isOpen, setIsOpen] = useState(false);
  if (!canGuest) return null;
  const label = i18n.t("forms:guest.title");
  return (
    <>
      <button type="button" className={className} title={label} aria-label={label} onClick={() => setIsOpen(true)}>
        <FormIcon name="ios_share" size={20} />
      </button>
      {isOpen && <GuestLinkDialog formId={formId} onClose={() => setIsOpen(false)} />}
    </>
  );
};

export default GuestLinkButton;
