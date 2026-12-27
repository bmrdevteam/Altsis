import React from "react";
import ReactDOM from "react-dom/client";
import "./utils/popGate"; // 라우터보다 먼저 뒤로 가기를 듣는다
import "./style/global.scss";
import "./style/variables.scss";
import "./style/fonts.scss";
import RouterPage from "./routes/RouterPage";
import { AuthProvider } from "./contexts/authContext";
import { CookiesProvider } from "react-cookie";
import { ThemeProvider } from "./contexts/themeContext";
import i18n from "./i18n";
import { guardImeEnter } from "./utils/imeEnter";

/* config */
// 읽을 때마다 화면 언어의 사전에서 찾는다(값으로 두면 처음 언어로 굳는다).
Object.defineProperty(globalThis, "SUCCESS_MESSAGE", { configurable: true, get: () => i18n.t("common:successMessage") });

guardImeEnter();

const root = ReactDOM.createRoot(
  document.getElementById("root") as HTMLElement
);
root.render(
  // <React.StrictMode>
  <CookiesProvider>
    <AuthProvider>
      <ThemeProvider>
        <RouterPage />
      </ThemeProvider>
    </AuthProvider>
  </CookiesProvider>
  // </React.StrictMode>
);

// Web Push용 Service Worker (구독은 설정에서 옵트인)
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // SW 미지원/등록 실패는 무시 (인앱 알림은 동작)
    });
  });

  // 잠금화면 알림 클릭 시 이미 열린 탭으로 딥링크 전달
  navigator.serviceWorker.addEventListener("message", (event) => {
    if (event.data?.type !== "NOTIFICATION_CLICK" || !event.data?.url) return;
    try {
      const target = new URL(event.data.url, window.location.origin);
      if (target.origin !== window.location.origin) return;
      const next = `${target.pathname}${target.search}${target.hash}`;
      if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== next) {
        window.location.assign(next);
      }
    } catch {
      // ignore malformed urls
    }
  });
}
