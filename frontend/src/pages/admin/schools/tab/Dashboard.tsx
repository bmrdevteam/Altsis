import i18n from "i18n";
import { storageCategoryLabel } from "utils/storageCategoryLabel";
import { useEffect, useState } from "react";
import style from "./dashboard.module.scss";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import Svg from "assets/svg/Svg";
import {
  TDashboard,
  TDashboardDelta,
  TDashboardPeriod,
  TDashboardScope,
  TSeasonStat,
  TTrafficStat,
  TStorageStat,
  TAIUsage,
  TDashboardDeltas,
} from "types/dashboard";
import {
  formatAlt,
  aiFeatureName,
  formatBytes,
  formatDate,
  formatDeltaPercent,
  formatNumber,
  getDeltaTone,
  responseTimeStatus,
  tokensToAlts,
} from "./dashboardFormat";

type Props = {
  schoolId: string;
};

const PERIODS: TDashboardPeriod[] = [7, 14, 30];

const SCOPES: TDashboardScope[] = ["school", "academy"];

const emptyDeltas = (): TDashboardDeltas => ({
  summary: {
    totalStudents: { absolute: null, percent: null },
    totalTeachers: { absolute: null, percent: null },
    totalCourses: { absolute: null, percent: null },
    totalEnrollments: { absolute: null, percent: null },
  },
  traffic: {
    requests: { absolute: null, percent: null },
    avgResponseTime: { absolute: null, percent: null },
    dataOut: { absolute: null, percent: null },
    uniqueUsers: { absolute: null, percent: null },
  },
  ai: {
    requests: { absolute: null, percent: null },
    totalTokens: { absolute: null, percent: null },
  },
});

const Dashboard = ({ schoolId }: Props) => {
  const { SchoolAPI } = useAPIv2();
  const [dashboard, setDashboard] = useState<TDashboard | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [period, setPeriod] = useState<TDashboardPeriod>(7);
  const [scope, setScope] = useState<TDashboardScope>("school");

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    SchoolAPI.RSchoolDashboard({
      params: { _id: schoolId },
      query: { period, scope },
    })
      .then(({ dashboard: data }) => {
        if (cancelled) return;
        setDashboard({
          ...data,
          deltas: data.deltas ?? emptyDeltas(),
          meta: data.meta ?? {
            period,
            scope,
            academyOnlyMetrics: ["traffic", "storage", "ai"],
            comparedTo: null,
            trafficComparedTo: "previousPeriod",
          },
        });
        setIsLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        ALERT_ERROR(err);
        setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [schoolId, period, scope]);

  return (
    <div className={style.dashboardContainer}>
      <div className={style.toolbar} role="toolbar" aria-label={i18n.t("admin:dashboard.filterAria")}>
        <div className={style.filterGroup}>
          <span className={style.filterLabel}>{i18n.t("admin:dashboard.period")}</span>
          <div className={style.segmented} role="group" aria-label={i18n.t("admin:dashboard.periodAria")}>
            {PERIODS.map((p) => (
              <button
                key={p}
                type="button"
                className={`${style.segmentBtn} ${
                  period === p ? style.segmentBtnActive : ""
                }`}
                aria-pressed={period === p}
                onClick={() => setPeriod(p)}
              >
                {i18n.t("admin:dashboard.days", { n: p })}
              </button>
            ))}
          </div>
        </div>
        <div className={style.filterGroup}>
          <span className={style.filterLabel}>{i18n.t("admin:dashboard.scopeLabel")}</span>
          <div className={style.segmented} role="group" aria-label={i18n.t("admin:dashboard.scopeAria")}>
            {SCOPES.map((s) => (
              <button
                key={s}
                type="button"
                className={`${style.segmentBtn} ${
                  scope === s ? style.segmentBtnActive : ""
                }`}
                aria-pressed={scope === s}
                onClick={() => setScope(s)}
              >
                {i18n.t(`admin:dashboard.scope.${s}` as const)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {isLoading && <DashboardSkeleton />}

      {!isLoading && !dashboard && (
        <div className={style.emptyMessage}>{i18n.t("admin:dashboard.loadFailed")}</div>
      )}

      {!isLoading && dashboard && (
        <>
          <SummaryCards
            summary={dashboard.summary}
            deltas={dashboard.deltas.summary}
            comparedTo={dashboard.meta.comparedTo}
            scope={dashboard.meta.scope}
          />

          <div className={style.mainGrid}>
            <TrafficSection
              stats={dashboard.trafficStats}
              deltas={dashboard.deltas.traffic}
              period={dashboard.meta.period}
            />
            {dashboard.storageStats.length > 0 ? (
              <StorageSection stats={dashboard.storageStats} />
            ) : (
              <section className={style.section} aria-label={i18n.t("admin:dashboard.s3")}>
                <h3 className={style.sectionTitle}>
                  {i18n.t("admin:dashboard.s3")}
                  <span className={style.sectionSubLabel}>{i18n.t("admin:dashboard.academyWide")}</span>
                </h3>
                <p className={style.emptyInline}>{i18n.t("admin:dashboard.noStorage")}</p>
              </section>
            )}
          </div>

          <AIUsageSection
            aiUsage={dashboard.aiUsage}
            deltas={dashboard.deltas.ai}
            period={dashboard.meta.period}
          />

          {dashboard.seasonStats.length > 0 && (
            <section className={style.section}>
              <h3 className={style.sectionTitle}>{i18n.t("admin:dashboard.bySeason")}</h3>
              <SeasonChart seasonStats={dashboard.seasonStats} />
            </section>
          )}
        </>
      )}
    </div>
  );
};

/* ─── Skeleton ─── */

const DashboardSkeleton = () => (
  <div className={style.skeletonRoot} aria-busy="true" aria-label={i18n.t("admin:dashboard.loading")}>
    <div className={style.summaryGrid}>
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className={`${style.summaryCard} ${style.skeletonCard}`}>
          <div className={style.skeletonLine} style={{ width: "40%" }} />
          <div className={style.skeletonLine} style={{ width: "70%", height: 28 }} />
        </div>
      ))}
    </div>
    <div className={style.mainGrid}>
      <div className={`${style.section} ${style.skeletonCard}`}>
        <div className={style.skeletonLine} style={{ width: "35%", marginBottom: 16 }} />
        <div className={style.skeletonChart} />
      </div>
      <div className={`${style.section} ${style.skeletonCard}`}>
        <div className={style.skeletonLine} style={{ width: "40%", marginBottom: 16 }} />
        <div className={style.skeletonChart} style={{ height: 120 }} />
      </div>
    </div>
  </div>
);

/* ─── Delta badge ─── */

const DeltaBadge = ({
  delta,
  invert = false,
  hint,
}: {
  delta?: TDashboardDelta;
  invert?: boolean;
  hint?: string;
}) => {
  const label = formatDeltaPercent(delta);
  if (!label) return null;
  const tone = getDeltaTone(delta, invert);
  return (
    <span
      className={`${style.deltaBadge} ${style[`delta_${tone}`]}`}
      title={hint}
    >
      {label}
    </span>
  );
};

/* ─── Summary Cards ─── */

const SummaryCards = ({
  summary,
  deltas,
  comparedTo,
  scope,
}: {
  summary: TDashboard["summary"];
  deltas: TDashboardDeltas["summary"];
  comparedTo: TDashboard["meta"]["comparedTo"];
  scope: TDashboardScope;
}) => {
  const cards: {
    label: string;
    value: number;
    unit: string;
    icon: string;
    tone: string;
    deltaKey: keyof TDashboardDeltas["summary"];
  }[] = [
    {
      label: i18n.t("admin:goals.student"),
      value: summary.totalStudents,
      unit: i18n.t("admin:dashboard.unitPeople"),
      icon: "users",
      tone: "toneStudents",
      deltaKey: "totalStudents",
    },
    {
      label: i18n.t("admin:goals.teacher"),
      value: summary.totalTeachers,
      unit: i18n.t("admin:dashboard.unitPeople"),
      icon: "user",
      tone: "toneTeachers",
      deltaKey: "totalTeachers",
    },
    {
      label: i18n.t("admin:dashboard.courses"),
      value: summary.totalCourses,
      unit: i18n.t("admin:dashboard.unitItems"),
      icon: "bookOpen",
      tone: "toneCourses",
      deltaKey: "totalCourses",
    },
    {
      label: i18n.t("admin:dashboard.enrollments"),
      value: summary.totalEnrollments,
      unit: i18n.t("admin:dashboard.unitCases"),
      icon: "list_check",
      tone: "toneEnrollments",
      deltaKey: "totalEnrollments",
    },
  ];

  const compareHint =
    comparedTo === "previousSeason" ? i18n.t("admin:dashboard.vsPrevSeason") : undefined;

  return (
    <div
      className={style.summaryGrid}
      role="group"
      aria-label={
        scope === "academy" ? i18n.t("admin:dashboard.academySummary") : i18n.t("admin:dashboard.schoolSummary")
      }
    >
      {cards.map((card) => (
        <div
          key={card.label}
          className={`${style.summaryCard} ${style[card.tone]}`}
        >
          <div className={style.summaryHeader}>
            <span className={style.summaryIcon} aria-hidden>
              <Svg type={card.icon} width="16px" height="16px" />
            </span>
            <span className={style.summaryLabel}>{card.label}</span>
            <DeltaBadge delta={deltas[card.deltaKey]} hint={compareHint} />
          </div>
          <div className={style.summaryValueRow}>
            <span className={style.summaryValue}>
              {formatNumber(card.value)}
            </span>
            <span className={style.summaryUnit}>{card.unit}</span>
          </div>
          {compareHint && deltas[card.deltaKey]?.percent !== null && (
            <span className={style.summaryHint}>{compareHint}</span>
          )}
        </div>
      ))}
    </div>
  );
};

/* ─── Traffic Section ─── */

const TrafficSection = ({
  stats,
  deltas,
  period,
}: {
  stats: TTrafficStat[];
  deltas: TDashboardDeltas["traffic"];
  period: TDashboardPeriod;
}) => {
  const totalRequests = stats.reduce((s, d) => s + d.requests, 0);
  const totalDataOut = stats.reduce((s, d) => s + d.dataOut, 0);
  const avgResponseTime =
    totalRequests > 0
      ? Math.round(
          stats.reduce((s, d) => s + d.avgResponseTime * d.requests, 0) /
            totalRequests
        )
      : 0;
  const maxRequests = Math.max(...stats.map((d) => d.requests), 1);
  const rtStatus = responseTimeStatus(avgResponseTime);

  return (
    <section className={style.section} aria-label={i18n.t("admin:dashboard.api")}>
      <h3 className={style.sectionTitle}>
        {i18n.t("admin:dashboard.api")}
        <span className={style.sectionSubLabel}>
          {i18n.t("admin:dashboard.academyRecent", { n: period })}
        </span>
      </h3>
      <div className={style.trafficSummary}>
        <div className={style.trafficCard}>
          <span className={style.trafficCardLabel}>{i18n.t("admin:dashboard.totalRequests")}</span>
          <span className={style.trafficCardValueRow}>
            <span className={style.trafficCardValue}>
              {formatNumber(totalRequests)}
            </span>
            <DeltaBadge
              delta={deltas.requests}
              hint={i18n.t("admin:dashboard.vsPrev")}
            />
          </span>
        </div>
        <div className={`${style.trafficCard} ${style[`status_${rtStatus}`]}`}>
          <span className={style.trafficCardLabel}>{i18n.t("admin:dashboard.avgResponse")}</span>
          <span className={style.trafficCardValueRow}>
            <span className={style.trafficCardValue}>{avgResponseTime}ms</span>
            <DeltaBadge
              delta={deltas.avgResponseTime}
              invert
              hint={i18n.t("admin:dashboard.vsPrevLower")}
            />
          </span>
        </div>
        <div className={style.trafficCard}>
          <span className={style.trafficCardLabel}>{i18n.t("admin:dashboard.dataOut")}</span>
          <span className={style.trafficCardValueRow}>
            <span className={style.trafficCardValue}>
              {formatBytes(totalDataOut)}
            </span>
            <DeltaBadge delta={deltas.dataOut} hint={i18n.t("admin:dashboard.vsPrev")} />
          </span>
        </div>
      </div>

      {stats.length > 0 ? (
        <div
          className={style.columnChart}
          role="img"
          aria-label={i18n.t("admin:dashboard.apiDailyAria", { n: period })}
        >
          {stats.map((stat) => {
            const heightPct = Math.max(
              (stat.requests / maxRequests) * 100,
              stat.requests > 0 ? 4 : 0
            );
            return (
              <div key={stat.date} className={style.columnItem}>
                <div className={style.columnValue}>
                  {stat.requests > 0 ? formatNumber(stat.requests) : ""}
                </div>
                <div className={style.columnTrack}>
                  <div
                    className={style.columnFill}
                    style={{ height: `${heightPct}%` }}
                    title={i18n.t("admin:dashboard.apiBarTitle", { date: formatDate(stat.date), requests: formatNumber(stat.requests), users: stat.uniqueUsers })}
                  />
                </div>
                <span className={style.columnLabel}>
                  {formatDate(stat.date)}
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <p className={style.emptyInline}>{i18n.t("admin:dashboard.noTraffic")}</p>
      )}
    </section>
  );
};

/* ─── Storage Section ─── */

const STORAGE_TONES = [
  "storageTone0",
  "storageTone1",
  "storageTone2",
  "storageTone3",
  "storageTone4",
  "storageTone5",
];

const StorageSection = ({ stats }: { stats: TStorageStat[] }) => {
  const totalCount = stats.reduce((s, d) => s + d.count, 0);
  const totalSize = stats.reduce((s, d) => s + d.totalSize, 0);
  const maxSize = Math.max(...stats.map((d) => d.totalSize), 1);

  return (
    <section className={style.section} aria-label={i18n.t("admin:dashboard.s3")}>
      <h3 className={style.sectionTitle}>
        {i18n.t("admin:dashboard.s3")}
        <span className={style.sectionSubLabel}>{i18n.t("admin:dashboard.academyWide")}</span>
      </h3>

      <div className={style.storageHero}>
        <span className={style.storageHeroValue}>{formatBytes(totalSize)}</span>
        <span className={style.storageHeroMeta}>
          {i18n.t(totalCount === 1 ? "admin:dashboard.objectsOne" : "admin:dashboard.objectsMany", { n: formatNumber(totalCount) })}
        </span>
      </div>

      {totalSize > 0 && (
        <div
          className={style.storageStack}
          role="img"
          aria-label={i18n.t("admin:dashboard.categoryAria")}
        >
          {/* 색은 아래 목록과 같은 순번으로 매긴다(0바이트 항목을 빼도 밀리지 않게, #2572) */}
          {stats
            .map((stat, idx) => stat.totalSize > 0 && (
              <div
                key={stat.name}
                className={`${style.storageStackSegment} ${
                  style[STORAGE_TONES[idx % STORAGE_TONES.length]]
                }`}
                style={{
                  width: `${(stat.totalSize / totalSize) * 100}%`,
                }}
                title={`${storageCategoryLabel(stat.key, stat.name)}: ${formatBytes(stat.totalSize)}`}
              />
            ))}
        </div>
      )}

      <div className={style.storageList}>
        {stats.map((stat, idx) => (
          <div key={stat.name} className={style.storageRow}>
            <div className={style.storageNameRow}>
              <span
                className={`${style.storageDot} ${
                  style[STORAGE_TONES[idx % STORAGE_TONES.length]]
                }`}
                aria-hidden
              />
              <span className={style.storageName}>{storageCategoryLabel(stat.key, stat.name)}</span>
            </div>
            <div className={style.storageBarWrap}>
              <div className={style.barTrack}>
                <div
                  className={`${style.barFill} ${
                    style[STORAGE_TONES[idx % STORAGE_TONES.length]]
                  }`}
                  style={{
                    width: `${(stat.totalSize / maxSize) * 100}%`,
                  }}
                />
              </div>
            </div>
            <div className={style.storageInfo}>
              <span className={style.storageCount}>
                {i18n.t("admin:dashboard.items", { n: formatNumber(stat.count) })}
              </span>
              <span className={style.storageSize}>
                {formatBytes(stat.totalSize)}
              </span>
              <span className={style.storagePct}>
                {totalSize > 0
                  ? `${Math.round((stat.totalSize / totalSize) * 100)}%`
                  : "0%"}
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};

/* ─── AI Usage Section ─── */

const AIUsageSection = ({
  aiUsage,
  deltas,
  period,
}: {
  aiUsage: TAIUsage;
  deltas: TDashboardDeltas["ai"];
  period: TDashboardPeriod;
}) => {
  const tokensPerAlt = aiUsage.tokensPerAlt || 10000;
  const periodTokens = aiUsage.daily.reduce((s, d) => s + d.totalTokens, 0);
  const periodAlts = aiUsage.totalAlts ?? tokensToAlts(periodTokens, tokensPerAlt);
  const periodRequests = aiUsage.daily.reduce((s, d) => s + d.requests, 0);
  const dailyAlts = aiUsage.daily.map((d) =>
    tokensToAlts(d.totalTokens, tokensPerAlt)
  );
  const maxAlts = Math.max(...dailyAlts, 1);
  const totalAlts = tokensToAlts(aiUsage.total.totalTokens, tokensPerAlt);
  const topUsers = aiUsage.topUsers || [];
  const byFeature = (aiUsage.byFeature || []).filter((f) => f.requests > 0);

  return (
    <section className={style.section} aria-label={i18n.t("admin:dashboard.ai")}>
      <h3 className={style.sectionTitle}>
        {i18n.t("admin:dashboard.ai")}
        <span className={style.sectionSubLabel}>
          {i18n.t("admin:dashboard.academyRecent", { n: period })}
        </span>
      </h3>
      <div className={style.aiSummary}>
        <div className={style.trafficCard}>
          <span className={style.trafficCardLabel}>{i18n.t("admin:dashboard.periodRequests")}</span>
          <span className={style.trafficCardValueRow}>
            <span className={style.trafficCardValue}>
              {i18n.t("admin:dashboard.times", { n: formatNumber(periodRequests) })}
            </span>
            <DeltaBadge delta={deltas.requests} hint={i18n.t("admin:dashboard.vsPrev")} />
          </span>
        </div>
        <div className={style.trafficCard}>
          <span className={style.trafficCardLabel}>{i18n.t("admin:dashboard.periodAlt")}</span>
          <span className={style.trafficCardValueRow}>
            <span className={style.trafficCardValue}>
              {formatAlt(periodAlts)}
            </span>
            <DeltaBadge delta={deltas.totalTokens} hint={i18n.t("admin:dashboard.vsPrev")} />
          </span>
        </div>
        <div className={style.trafficCard}>
          <span className={style.trafficCardLabel}>{i18n.t("admin:dashboard.totalReq")}</span>
          <span className={style.trafficCardValue}>
            {i18n.t("admin:dashboard.times", { n: formatNumber(aiUsage.total.requests) })}
          </span>
        </div>
        <div className={style.trafficCard}>
          <span className={style.trafficCardLabel}>{i18n.t("admin:dashboard.totalAlt")}</span>
          <span className={style.trafficCardValue}>{formatAlt(totalAlts)}</span>
        </div>
      </div>
      <p className={style.aiCostNote}>
        {i18n.t("admin:dashboard.altNote", { n: formatNumber(tokensPerAlt) })}
      </p>
      {aiUsage.daily.some((d) => d.totalTokens > 0) ? (
        <div
          className={style.columnChart}
          role="img"
          aria-label={i18n.t("admin:dashboard.aiDailyAria", { n: period })}
        >
          {aiUsage.daily.map((day, i) => {
            const alts = dailyAlts[i];
            const heightPct = Math.max(
              (alts / maxAlts) * 100,
              alts > 0 ? 4 : 0
            );
            return (
              <div key={day.date} className={style.columnItem}>
                <div className={style.columnValue}>
                  {alts > 0 ? formatAlt(alts) : ""}
                </div>
                <div className={style.columnTrack}>
                  <div
                    className={`${style.columnFill} ${style.columnFillAi}`}
                    style={{ height: `${heightPct}%` }}
                    title={i18n.t("admin:dashboard.aiBarTitle", { date: formatDate(day.date), alts: formatAlt(alts), requests: day.requests })}
                  />
                </div>
                <span className={style.columnLabel}>
                  {formatDate(day.date)}
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <p className={style.emptyInline}>{i18n.t("admin:dashboard.noAi")}</p>
      )}
      {topUsers.length > 0 && (
        <div className={style.aiTopUsers}>
          <h4 className={style.aiTopUsersTitle}>{i18n.t("admin:dashboard.topUsers")}</h4>
          <table className={style.aiTopTable}>
            <thead>
              <tr>
                <th scope="col">{i18n.t("admin:dashboard.user")}</th>
                <th scope="col">{i18n.t("admin:dashboard.requests")}</th>
                <th scope="col">Alt</th>
              </tr>
            </thead>
            <tbody>
              {topUsers.map((u) => (
                <tr key={u.userId}>
                  <td>
                    <span className={style.aiTopName}>{u.userName}</span>
                    <span className={style.aiTopId}>{u.userId}</span>
                  </td>
                  <td>{formatNumber(u.requests)}</td>
                  <td>
                    {formatAlt(
                      u.totalAlts ?? tokensToAlts(u.totalTokens, tokensPerAlt)
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {byFeature.length > 0 && (
        <div className={style.aiTopUsers}>
          <h4 className={style.aiTopUsersTitle}>{i18n.t("admin:dashboard.byFeature")}</h4>
          <table className={style.aiTopTable}>
            <thead>
              <tr>
                <th scope="col">{i18n.t("admin:dashboard.feature_")}</th>
                <th scope="col">{i18n.t("admin:dashboard.requests")}</th>
                <th scope="col">Alt</th>
                <th scope="col">{i18n.t("admin:dashboard.share")}</th>
              </tr>
            </thead>
            <tbody>
              {byFeature.map((f) => (
                <tr key={f.feature}>
                  <td>
                    <span className={style.aiTopName}>
                      {aiFeatureName(f.feature, f.label)}
                    </span>
                  </td>
                  <td>{formatNumber(f.requests)}</td>
                  <td>
                    {formatAlt(
                      f.totalAlts ?? tokensToAlts(f.totalTokens, tokensPerAlt)
                    )}
                  </td>
                  <td>
                    {periodTokens > 0
                      ? `${Math.round((f.totalTokens / periodTokens) * 100)}%`
                      : "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

/* ─── Season Comparison Chart ─── */

const SeasonChart = ({ seasonStats }: { seasonStats: TSeasonStat[] }) => {
  const recent = seasonStats.slice(0, 6).reverse();
  const maxCount = Math.max(
    ...recent.map((s) => Math.max(s.studentCount, s.teacherCount)),
    1
  );

  return (
    <div className={style.barChartContainer}>
      {recent.map((season) => (
        <div key={season._id} className={style.seasonRow}>
          <div className={style.barRowTop}>
            <span className={style.barLabel}>
              {season.year} {season.term}
              {season.isActivated && (
                <span className={style.activeBadge}>{i18n.t("admin:dashboard.active")}</span>
              )}
            </span>
          </div>
          <div className={style.dualBarGroup}>
            <div className={style.dualBarRow}>
              <span className={style.dualBarLabel}>{i18n.t("admin:goals.student")}</span>
              <div className={style.barTrack}>
                <div
                  className={style.barFill}
                  style={{
                    width: `${(season.studentCount / maxCount) * 100}%`,
                  }}
                />
              </div>
              <span className={style.barValue}>{i18n.t("admin:c.people", { n: season.studentCount })}</span>
            </div>
            <div className={style.dualBarRow}>
              <span className={style.dualBarLabel}>{i18n.t("admin:goals.teacher")}</span>
              <div className={style.barTrack}>
                <div
                  className={`${style.barFill} ${style.barFillSecondary}`}
                  style={{
                    width: `${(season.teacherCount / maxCount) * 100}%`,
                  }}
                />
              </div>
              <span className={style.barValue}>{i18n.t("admin:c.people", { n: season.teacherCount })}</span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

export default Dashboard;
