import i18n from "i18n";
import FormPermissionEditor, { DEFAULT_FORM_PERMISSION, FormPermission } from "components/formPermission/FormPermissionEditor";
import React, { useState, useEffect } from "react";
import { useAppNavigate } from "hooks/useAppNavigate";
import Popup from "components/popup/Popup";
import Button from "components/button/Button";
import Input from "components/input/Input";
import useAPIv2 from "hooks/useAPIv2";
import { alertReason } from "hooks/_message";
import { objectDownloadAsJson } from "functions/functions";
import { formListPath } from "pages/admin/forms/formTabs";
import useEditorStore from "../store/useEditorStore";

type Props = {
  setState: (v: boolean) => void;
};

const FormSettingsPopup = ({ setState }: Props) => {
  const navigate = useAppNavigate();
  const { FormAPI } = useAPIv2();
  const formId = useEditorStore((s) => s.formId);
  const title = useEditorStore((s) => s.title);
  const setTitle = useEditorStore((s) => s.setTitle);
  const formType = useEditorStore((s) => s.formType);
  const setModalOpen = useEditorStore((s) => s.setModalOpen);

  useEffect(() => {
    setModalOpen(true);
    return () => setModalOpen(false);
  }, [setModalOpen]);

  const [localTitle, setLocalTitle] = useState(title);
  const [activeTab, setActiveTab] = useState<"general" | "permission">("general");
  const [permission, setPermission] = useState<FormPermission>(DEFAULT_FORM_PERMISSION);

  useEffect(() => {
    FormAPI.RForm({ params: { _id: formId } })
      .then(({ form }) => {
        if (form.permissionView) setPermission(form.permissionView);
      })
      .catch(alertReason);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formId]);

  const handleTitleSave = () => {
    setTitle(localTitle);
  };

  // 사본은 보고 있는 내용 그대로다. 아직 저장하지 않은 글도 담는다.
  const handleCopy = async () => {
    try {
      const { title, blocks } = useEditorStore.getState();
      await FormAPI.CCopyForm({ params: { _id: formId }, data: { title: title.trim(), data: blocks } });
      alert(i18n.t("editor:form.copied"));
      navigate(formListPath(formType));
    } catch (err) {
      alertReason(err);
    }
  };

  const handleArchive = async () => {
    try {
      await FormAPI.UArchiveForm({ params: { _id: formId } });
      alert(i18n.t("editor:form.archived"));
      navigate(formListPath(formType));
    } catch (err) {
      alertReason(err);
    }
  };

  const handleDownload = async () => {
    try {
      const { form } = await FormAPI.RForm({ params: { _id: formId } });
      objectDownloadAsJson(form);
      alert(i18n.t("editor:form.downloaded"));
    } catch (err) {
      alertReason(err);
    }
  };

  return (
    <Popup
      setState={setState}
      title={i18n.t("editor:form.settings")}
      closeBtn
      contentScroll
      style={{ maxWidth: "480px", width: "100%" }}
    >
      <div style={{ padding: "16px 0" }}>
        {/* Tab bar for print forms */}
        {formType === "print" && (
          <div
            style={{
              display: "flex",
              marginBottom: "16px",
              borderRadius: "6px",
              overflow: "hidden",
              backgroundColor: "var(--component-color)",
            }}
          >
            <button
              onClick={() => setActiveTab("general")}
              style={{
                flex: 1,
                padding: "8px 0",
                fontSize: "12px",
                fontWeight: 600,
                border: "none",
                cursor: "pointer",
                backgroundColor: activeTab === "general" ? "var(--accent-5)" : "transparent",
                color: activeTab === "general" ? "var(--accent-1)" : "var(--accent-3)",
              }}
            >
              {i18n.t("editor:form.tabGeneral")}
            </button>
            <button
              onClick={() => setActiveTab("permission")}
              style={{
                flex: 1,
                padding: "8px 0",
                fontSize: "12px",
                fontWeight: 600,
                border: "none",
                cursor: "pointer",
                backgroundColor: activeTab === "permission" ? "var(--accent-5)" : "transparent",
                color: activeTab === "permission" ? "var(--accent-1)" : "var(--accent-3)",
              }}
            >
              {i18n.t("editor:form.tabPermission")}
            </button>
          </div>
        )}

        {activeTab === "general" && (
          <>
            {/* Title */}
            <div style={{ marginBottom: "24px" }}>
              <div style={{ fontWeight: 600, marginBottom: "8px" }}>{i18n.t("editor:form.title")}</div>
              <div style={{ display: "flex", gap: "8px" }}>
                <Input
                  value={localTitle}
                  onChange={(e: any) => setLocalTitle(e.target.value)}
                  style={{ flex: 1 }}
                />
                <Button
                  type="ghost"
                  onClick={handleTitleSave}
                  style={{
                    padding: "8px 16px",
                    borderRadius: "4px",
                    border: "1px solid var(--accent-4)",
                  }}
                >
                  {i18n.t("editor:c.apply")}
                </Button>
              </div>
            </div>

            {/* Actions */}
            <div style={{ fontWeight: 600, marginBottom: "12px" }}>{i18n.t("editor:form.actions")}</div>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <Button
                type="ghost"
                onClick={handleCopy}
                style={{
                  width: "100%",
                  padding: "12px",
                  borderRadius: "8px",
                  border: "1px solid var(--accent-4)",
                  justifyContent: "flex-start",
                }}
              >
                {i18n.t("editor:c.copy")}
              </Button>
              <Button
                type="ghost"
                onClick={handleArchive}
                style={{
                  width: "100%",
                  padding: "12px",
                  borderRadius: "8px",
                  border: "1px solid var(--accent-4)",
                  justifyContent: "flex-start",
                }}
              >
                {i18n.t("editor:form.archive")}
              </Button>
              <Button
                type="ghost"
                onClick={handleDownload}
                style={{
                  width: "100%",
                  padding: "12px",
                  borderRadius: "8px",
                  border: "1px solid var(--accent-4)",
                  justifyContent: "flex-start",
                }}
              >
                {i18n.t("editor:c.download")}
              </Button>
            </div>
          </>
        )}

        {activeTab === "permission" && formType === "print" && (
          <FormPermissionEditor formId={formId} value={permission} onSaved={setPermission} />
        )}
      </div>
    </Popup>
  );
};

export default FormSettingsPopup;
