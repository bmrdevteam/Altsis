/**
 * 학원 소유자: Alter가 부를 외부 MCP 서버(원격, https)와 허용 도구를 관리한다.
 * 서버를 등록하면 도구 목록을 받아 오고, 도구는 모두 꺼진 채로 온다. 소유자가 고른 도구만 Alter가 부른다.
 * 도구마다 학교 밖으로 보낼 인자도 소유자가 고른다(기본 차단, #880).
 */
import i18n from "i18n";
import { useEffect, useState } from "react";
import Button from "components/button/Button";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { TAlterMcpServer, TAlterMcpServerTool } from "types/alterMcpServers";
import { fieldNote, missingRequired, nextAllowedFields, serverDetail } from "./externalMcpModel";
import style from "./Index.module.scss";

type Props = { academyId: string };

const ExternalMcpServers = ({ academyId }: Props) => {
  const { AlterMcpServerAPI } = useAPIv2();
  const [servers, setServers] = useState<TAlterMcpServer[]>([]);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const data = await AlterMcpServerAPI.RAlterMcpServers({ params: { academyId } });
    setServers(data.servers || []);
  };

  useEffect(() => {
    load().catch(ALERT_ERROR);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [academyId]);

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await work();
      await load();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };

  const add = () =>
    run(async () => {
      await AlterMcpServerAPI.CAlterMcpServer({
        params: { academyId },
        data: { name: name.trim(), url: url.trim(), token: token.trim() || undefined },
      });
      setName("");
      setUrl("");
      setToken("");
    });

  const toggleTool = (server: TAlterMcpServer, toolName: string, allowed: boolean) => {
    const next = server.tools
      .filter((row) => (row.name === toolName ? allowed : row.allowed))
      .map((row) => row.name);
    return run(() =>
      AlterMcpServerAPI.UAlterMcpServer({ params: { academyId, id: server._id }, data: { allowedTools: next } }),
    );
  };

  const toggleField = (server: TAlterMcpServer, tool: TAlterMcpServerTool, key: string, on: boolean) =>
    run(() =>
      AlterMcpServerAPI.UAlterMcpServer({
        params: { academyId, id: server._id },
        data: { allowedFields: { [tool.name]: nextAllowedFields(tool, key, on) } },
      }),
    );

  const remove = (server: TAlterMcpServer) => {
    if (!window.confirm(i18n.t("owner:mcp.confirmRemove", { name: server.name }))) return;
    return run(() => AlterMcpServerAPI.DAlterMcpServer({ params: { academyId, id: server._id } }));
  };

  return (
    <div className={style.card}>
      <div className={style.statusLabel}>{i18n.t("owner:mcp.title")}</div>
      <p className={style.sectionDesc}>
        {i18n.t("owner:mcp.desc")}
      </p>
      <div className={style.badges}>
        <input aria-label={i18n.t("owner:mcp.nameAria")} placeholder={i18n.t("owner:mcp.namePlaceholder")} value={name} onChange={(e) => setName(e.target.value)} />
        <input aria-label={i18n.t("owner:mcp.urlAria")} placeholder="https://…/mcp" value={url} onChange={(e) => setUrl(e.target.value)} />
        <input
          aria-label={i18n.t("owner:mcp.token")}
          type="password"
          placeholder={i18n.t("owner:mcp.tokenPlaceholder")}
          value={token}
          onChange={(e) => setToken(e.target.value)}
          autoComplete="off"
        />
        <Button
          type="ghost"
          style={{ borderRadius: "4px", height: "32px" }}
          onClick={() => void add()}
          disabled={busy || !name.trim() || !url.trim()}
        >
          {i18n.t("owner:mcp.add")}
        </Button>
      </div>
      {servers.length === 0 ? <p className={style.sectionDesc}>{i18n.t("owner:mcp.empty")}</p> : null}
      {servers.map((server) => (
        <div key={server._id} className={style.card} aria-label={i18n.t("owner:mcp.serverAria", { name: server.name })}>
          <div className={style.statusRow}>
            <div className={style.statusMeta}>
              <div className={style.statusLabel}>{server.name}</div>
              <p className={style.sectionDesc}>{serverDetail(server)}</p>
            </div>
            <div className={style.badges}>
              <Button
                type="ghost"
                style={{ borderRadius: "4px", height: "32px" }}
                onClick={() =>
                  void run(() =>
                    AlterMcpServerAPI.UAlterMcpServer({
                      params: { academyId, id: server._id },
                      data: { enabled: !server.enabled },
                    }),
                  )
                }
                disabled={busy}
              >
                {server.enabled ? i18n.t("owner:mcp.turnOff") : i18n.t("owner:mcp.turnOn")}
              </Button>
              <Button
                type="ghost"
                style={{ borderRadius: "4px", height: "32px" }}
                onClick={() =>
                  void run(() => AlterMcpServerAPI.SyncAlterMcpServer({ params: { academyId, id: server._id } }))
                }
                disabled={busy}
              >
                {i18n.t("owner:mcp.sync")}
              </Button>
              <Button
                type="ghost"
                style={{ borderRadius: "4px", height: "32px" }}
                onClick={() => void remove(server)}
                disabled={busy}
              >
                {i18n.t("owner:mcp.remove")}
              </Button>
            </div>
          </div>
          <ul aria-label={i18n.t("owner:mcp.toolsAria", { name: server.name })}>
            {server.tools.map((tool) => (
              <li key={tool.name}>
                <label>
                  <input
                    type="checkbox"
                    checked={tool.allowed}
                    disabled={busy || !tool.readOnlyHint}
                    onChange={(e) => void toggleTool(server, tool.name, e.target.checked)}
                  />{" "}
                  <strong>{tool.title || tool.name}</strong>
                  {tool.readOnlyHint ? i18n.t("owner:mcp.readOnly") : i18n.t("owner:mcp.notReadOnly")}
                  {tool.description ? ` — ${tool.description}` : ""}
                </label>
                {tool.allowed && tool.fields?.length ? (
                  <ul aria-label={i18n.t("owner:mcp.fieldsAria", { name: tool.name })}>
                    {tool.fields.map((field) => (
                      <li key={field.key}>
                        <label>
                          <input
                            type="checkbox"
                            checked={field.allowed}
                            disabled={busy || field.sensitive}
                            onChange={(e) => void toggleField(server, tool, field.key, e.target.checked)}
                          />{" "}
                          {field.key}
                          {fieldNote(field) ? ` · ${fieldNote(field)}` : ""}
                        </label>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {missingRequired(tool) ? <p className={style.sectionDesc}>{missingRequired(tool)}</p> : null}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
};

export default ExternalMcpServers;
