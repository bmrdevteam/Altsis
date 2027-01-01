import i18n from "i18n";
import FormPermissionEditor, { DEFAULT_FORM_PERMISSION, FormPermission } from "components/formPermission/FormPermissionEditor";
import Popup from "components/popup/Popup";
import { useState } from "react";

type Props = {
  form: any;
  setState: (v: boolean) => void;
  onUpdate?: () => void;
};

const FormPermissionPopup = ({ form, setState, onUpdate }: Props) => {
  const [permission, setPermission] = useState<FormPermission>(form.permissionView || DEFAULT_FORM_PERMISSION);

  return (
    <Popup
      setState={setState}
      title={i18n.t("admin:forms.permP.title", { title: form.title })}
      closeBtn
      contentScroll
      style={{ maxWidth: "520px", width: "100%" }}
    >
      <div style={{ padding: "16px 0" }}>
        <FormPermissionEditor
          formId={form._id}
          value={permission}
          onSaved={(saved) => {
            setPermission(saved);
            onUpdate?.();
          }}
        />
      </div>
    </Popup>
  );
};

export default FormPermissionPopup;
