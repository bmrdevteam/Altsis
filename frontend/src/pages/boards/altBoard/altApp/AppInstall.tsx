import { useEffect, useState } from "react";
import Button from "components/button/Button";
import style from "./appStudio.module.scss";

type BeforeInstallPrompt = Event & {
  prompt: () => Promise<void>;
};

const AppInstall = () => {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPrompt | null>(null);
  const [guide, setGuide] = useState("");

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as BeforeInstallPrompt);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  const install = async () => {
    if (promptEvent) {
      await promptEvent.prompt();
      setPromptEvent(null);
      setGuide("");
      return;
    }
    const ios = /iphone|ipad|ipod/i.test(window.navigator.userAgent);
    setGuide(ios
      ? "Safari의 공유 버튼을 누른 뒤 '홈 화면에 추가'를 고르세요."
      : "브라우저 메뉴에서 '앱 설치' 또는 '홈 화면에 추가'를 고르세요.");
  };

  return (
    <div className={style.install}>
      <Button type="ghost" className={style.ghostBtn} onClick={install}>앱 설치</Button>
      {guide && <p className={style.installGuide}>{guide}</p>}
    </div>
  );
};

export default AppInstall;
