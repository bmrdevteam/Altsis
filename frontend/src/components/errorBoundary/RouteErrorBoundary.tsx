import i18n from "i18n";
import { Component, ReactNode } from "react";
import { useLocation } from "react-router-dom";

type Props = { children: ReactNode; resetKey: string };
type State = { error: Error | null };

/**
 * 한 화면이 그리다 오류를 내면 앱 전체가 흰 화면이 됐다(#813: 강의실 현황을 새로고침하면 학기 정보를
 * 읽기 전에 그리다 멈춤). 오류 경계가 없어 메뉴·Alter까지 같이 사라졌다.
 * 화면(경로) 단위로 오류를 막아 그 화면 자리에만 안내를 띄우고, 다른 화면으로 가면 다시 그린다.
 */
class Boundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error) {
    // 콘솔에 남겨 원인을 찾을 수 있게 한다.
    console.error(i18n.t("common:ui.error.log"), error);
  }

  componentDidUpdate(prev: Props) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" style={{ padding: "48px 24px", textAlign: "center" }}>
        <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>
          {i18n.t("common:ui.error.title")}
        </div>
        <div style={{ color: "var(--text-secondary, #666)", marginBottom: 16 }}>
          {i18n.t("common:ui.error.desc")}
        </div>
        <button type="button" onClick={() => window.location.reload()}>
          {i18n.t("common:ui.error.refresh")}
        </button>
      </div>
    );
  }
}

const RouteErrorBoundary = ({ children }: { children: ReactNode }) => {
  const location = useLocation();
  return <Boundary resetKey={location.pathname}>{children}</Boundary>;
};

export default RouteErrorBoundary;
