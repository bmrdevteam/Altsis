import { useEffect, useState } from "react";
import QRCode from "qrcode";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import style from "./appStudio.module.scss";

type Props = {
  academyId: string;
  token: string;
  shortCode: string;
  onClose: () => void;
};

const AppShare = ({ academyId, token, shortCode, onClose }: Props) => {
  const origin = window.location.origin;
  const url = `${origin}/${academyId}/apps/${token}`;
  const shortUrl = shortCode ? `${origin}/${academyId}/a/${shortCode}` : url;
  const [qr, setQr] = useState("");
  const [copied, setCopied] = useState("");

  useEffect(() => {
    QRCode.toDataURL(url, { margin: 1, width: 220 }).then(setQr).catch(() => setQr(""));
  }, [url]);

  const copy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
    } catch {
      setCopied("");
    }
  };

  return (
    <Popup
      title="앱 주소"
      setState={(open: boolean) => {
        if (!open) onClose();
      }}
      closeBtn
      style={{ maxWidth: "420px", width: "100%" }}
      footer={
        <div className={style.shareFoot}>
          <Button type="ghost" className={style.ghostBtn} onClick={() => copy(shortUrl, "짧은 주소")}>짧은 주소 복사</Button>
          <Button type="solid" className={style.primaryBtn} onClick={() => copy(url, "주소")}>주소 복사</Button>
        </div>
      }
    >
      <div className={style.share}>
        <p className={style.note}>이 주소로 들어가면 앱만 보입니다. 보드 멤버만 열 수 있어요.</p>
        {qr ? <img src={qr} alt="앱 주소 QR" width={200} height={200} /> : <></>}
        <code>{url}</code>
        <p className={style.note} role="status">{copied ? `${copied}를 복사했습니다.` : shortUrl}</p>
      </div>
    </Popup>
  );
};

export default AppShare;
