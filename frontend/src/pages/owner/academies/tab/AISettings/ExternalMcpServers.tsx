/**
 * 학원 소유자: Alter가 부를 외부 MCP 서버(원격, https)와 허용 도구를 관리한다.
 * 서버를 등록하면 도구 목록을 받아 오고, 도구는 모두 꺼진 채로 온다. 소유자가 고른 도구만 Alter가 부른다.
 * 도구마다 학교 밖으로 보낼 인자도 소유자가 고른다(기본 차단, #880).
 */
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
    if (!window.confirm(`'${server.name}' 서버를 지울까요? 저장한 토큰도 함께 지웁니다.`)) return;
    return run(() => AlterMcpServerAPI.DAlterMcpServer({ params: { academyId, id: server._id } }));
  };

  return (
    <div className={style.card}>
      <div className={style.statusLabel}>외부 MCP 서버</div>
      <p className={style.sectionDesc}>
        https 공개 주소의 원격 MCP 서버만 등록합니다. 도구는 모두 꺼진 채로 오며, 서버가 읽기 전용이라고
        밝힌 도구 가운데 여기서 허용한 것만 교사 채팅에서 Alter가 부릅니다. 도구 설명이나 인자가 바뀌면
        허용이 풀립니다. 인자도 기본으로 막혀 있어, 도구마다 여기서 고른 인자만 학교 밖으로 보냅니다.
        학생 이름·연락처·평가처럼 보이는 인자는 고를 수 없습니다. 결과는 외부 글로 다루고, 외부 글만 보고는
        저장하거나 보내지 않습니다. 학생 정보를 읽은 요청이나 학생 이름이 든 인자도 보내지 않습니다. 메일
        보내기처럼 밖으로 쓰는 도구는 아직 허용하지 않습니다. 토큰은 암호화해 저장하고 다시 보여 주지 않습니다.
      </p>
      <div className={style.badges}>
        <input aria-label="서버 이름" placeholder="이름(예: docs)" value={name} onChange={(e) => setName(e.target.value)} />
        <input aria-label="서버 주소" placeholder="https://…/mcp" value={url} onChange={(e) => setUrl(e.target.value)} />
        <input
          aria-label="토큰"
          type="password"
          placeholder="토큰(선택)"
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
          서버 추가
        </Button>
      </div>
      {servers.length === 0 ? <p className={style.sectionDesc}>등록한 서버가 없습니다.</p> : null}
      {servers.map((server) => (
        <div key={server._id} className={style.card} aria-label={`외부 MCP 서버 ${server.name}`}>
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
                {server.enabled ? "끄기" : "켜기"}
              </Button>
              <Button
                type="ghost"
                style={{ borderRadius: "4px", height: "32px" }}
                onClick={() =>
                  void run(() => AlterMcpServerAPI.SyncAlterMcpServer({ params: { academyId, id: server._id } }))
                }
                disabled={busy}
              >
                도구 다시 받기
              </Button>
              <Button
                type="ghost"
                style={{ borderRadius: "4px", height: "32px" }}
                onClick={() => void remove(server)}
                disabled={busy}
              >
                지우기
              </Button>
            </div>
          </div>
          <ul aria-label={`${server.name} 도구`}>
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
                  {tool.readOnlyHint ? " · 읽기 전용" : " · 읽기 전용 표시가 없어 허용할 수 없음"}
                  {tool.description ? ` — ${tool.description}` : ""}
                </label>
                {tool.allowed && tool.fields?.length ? (
                  <ul aria-label={`${tool.name} 보낼 인자`}>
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
