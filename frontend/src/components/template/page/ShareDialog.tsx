/**
 * 「공유」: 작성자는 범위(나만 · 아카데미 · 전체)를 바꾸고, 볼 수 있는 사람은 링크를 복사하거나 채팅으로 보낸다.
 * 범위를 넓히면 서버가 이름 검사를 한다: 찾은 것이 있으면 보여 주고, 다시 누르면 그대로 저장한다.
 * 「나만」이면 받은 사람이 열 수 없으므로 링크와 채팅을 막는다.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import { useAuth } from "contexts/authContext";
import NameCheckList, { useNameCheck } from "components/template/NameCheck";
import ShareChoice from "components/template/ShareChoice";
import base from "components/template/template.module.scss";
import { copyClipBoard } from "functions/functions";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { useAppPrefix } from "hooks/useAppPrefix";
import useTemplateAPI from "hooks/useTemplateAPI";
import { TTemplate, TTemplateScope } from "types/template";
import { templatePath } from "./templateLink";
import ChatSend from "./ChatSend";
import TemplateDialog from "./TemplateDialog";
import style from "./page.module.scss";

type Props = { template: TTemplate; onSaved: (template: TTemplate) => void; onClose: () => void };

const ShareDialog = ({ template, onSaved, onClose }: Props) => {
  const { t } = useTranslation("common");
  const { currentSchool } = useAuth();
  const { UTemplate } = useTemplateAPI();
  const prefix = useAppPrefix();
  const nameCheck = useNameCheck();
  const [scope, setScope] = useState<TTemplateScope>(template.scope);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [toChat, setToChat] = useState(false);
  const canEdit = Boolean(template.can?.edit);
  const closed = template.scope === "private";
  const hasChat = currentSchool?.chatEnabled !== false && currentSchool?.academyFeatures?.chatEnabled !== false;
  const url = `${window.location.origin}${prefix}${templatePath(template._id)}`;

  const save = async () => {
    setBusy(true);
    try {
      const saved = await nameCheck.send((acceptNameCheck) => UTemplate({ params: { _id: template._id }, data: { scope, acceptNameCheck } }));
      if (saved) onSaved(saved.template);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    const result = await copyClipBoard(url);
    if (typeof result === "string") setCopied(true);
    else ALERT_ERROR(result);
  };

  return (
    <TemplateDialog
      title={template.title}
      busy={busy}
      onClose={onClose}
      actions={
        canEdit && (
          <button type="button" className={base.primaryBtn} disabled={busy || scope === template.scope} onClick={save}>
            {t(busy ? "template.saving" : nameCheck.found ? "template.nameCheck.proceed" : "template.save")}
          </button>
        )
      }
    >
      {canEdit && (
        <ShareChoice
          value={scope}
          onChange={(next) => {
            setScope(next);
            nameCheck.reset();
          }}
        />
      )}
      {nameCheck.found && <NameCheckList check={nameCheck.found} />}
      <div className={style.shareRow}>
        <button type="button" className={base.outlineBtn} disabled={closed} onClick={copy}>
          <Svg type={copied ? "check" : "link"} width="18px" height="18px" />
          {t(copied ? "template.page.copied" : "template.page.copyLink")}
        </button>
        {hasChat && (
          <button type="button" className={base.outlineBtn} disabled={closed} aria-expanded={toChat} onClick={() => setToChat(!toChat)}>
            <Svg type="chat" width="18px" height="18px" />
            {t("template.page.toChat")}
          </button>
        )}
      </div>
      {toChat && !closed && <ChatSend content={`${template.title}\n${url}`} />}
    </TemplateDialog>
  );
};

export default ShareDialog;
