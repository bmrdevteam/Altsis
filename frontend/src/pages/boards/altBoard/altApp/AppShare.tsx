import { useEffect, useState } from "react";
import QRCode from "qrcode";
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
    <div className={style.shareBackdrop} onClick={onClose}>
      <div className={style.shareCard} onClick={(event) => event.stopPropagation()} role="dialog" aria-label="앱 나누기">
        <h2>앱 주소</h2>
        <p>이 주소로 들어가면 앱만 보입니다. 보드 멤버만 열 수 있어요.</p>
        {qr && <img src={qr} alt="앱 주소 QR" width={220} height={220} />}
        <code>{url}</code>
        <div className={style.actions}>
          <button type="button" className={style.publish} onClick={() => copy(url, "주소")}>주소 복사</button>
          <button type="button" className={style.choice} onClick={() => copy(shortUrl, "짧은 주소")}>짧은 주소 복사</button>
          <button type="button" className={style.choice} onClick={onClose}>닫기</button>
        </div>
        <p className={style.note}>{copied ? `${copied}를 복사했습니다.` : shortUrl}</p>
      </div>
    </div>
  );
};

export default AppShare;
