import { useEffect, useState } from "react";
import { Link } from "react-router";
import { api, apiList } from "@/api/client";
import { downloadAuthorized } from "@/api/download";
import { AsciiMeter } from "@/components/meter/AsciiMeter";
import { Sparkline } from "@/components/meter/Sparkline";
import { ScreenChrome } from "@/components/shell/ScreenChrome";
import { Button } from "@/components/ui/button";
import { reduceOps } from "@/fsm/panels";
import { useMachine } from "@/fsm/use-machine";
import { meterRatio, meterTone } from "@/lib/ascii-meter";
import { fmtBytes, relativeTime } from "@/lib/format";

type Health = {
  status: string;
  redis?: { ok: boolean; latency_ms?: number };
  storage?: {
    ok: boolean;
    backend?: string;
    latency_ms?: number;
    used_bytes?: number;
    assigned_bytes?: number;
  };
};

type AuditRow = {
  action?: string;
  username?: string;
  ip_address?: string;
  details?: string;
  created_at?: string;
};

type Analytics = {
  usage?: {
    files?: number;
    storage_bytes?: number;
    downloads?: number;
    users_active?: number;
    users_total?: number;
    quota_hot?: number;
    garage_used_bytes?: number;
    garage_assigned_bytes?: number;
    blocked_ips?: number;
    users_by_role?: Record<string, number>;
    links?: Record<string, number>;
  };
  invite_funnel?: {
    minted?: number;
    open?: number;
    used?: number;
    revoked?: number;
    expired?: number;
    conversion_pct?: number;
  };
  top_files?: Array<{
    id: number;
    filename: string;
    mime_type?: string;
    uploader?: string;
    downloads: number;
    size_bytes: number;
    link_count: number;
  }>;
  total_files?: number;
  total_storage_bytes?: number;
  total_downloads?: number;
  active_users?: number;
  blocked_ips?: number;
  series?: {
    uploads?: Array<{ day: string; files: number; bytes: number }>;
  };
};

type Abuse = {
  redis_ok?: boolean;
  limiter_key_count?: number;
  redis_blocks?: Array<{ ip: string; ttl_seconds?: number }>;
  db_blocks?: unknown[];
};

const AUDIT_FILTERS = [
  "all",
  "auth",
  "invite",
  "user",
  "file",
  "link",
  "setting",
] as const;

export function OpsPage({ onHub }: { onHub?: () => void }) {
  const [panel, send] = useMachine(reduceOps, { type: "overview" as const });
  const [health, setHealth] = useState<Health | null>(null);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [abuse, setAbuse] = useState<Abuse | null>(null);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [filter, setFilter] = useState<(typeof AUDIT_FILTERS)[number]>("all");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function boot() {
      try {
        const [h, a, b, log] = await Promise.all([
          fetch("/healthz", { headers: { Accept: "application/json" } }).then(
            (res) => res.json() as Promise<Health>,
          ),
          api<Analytics>("/api/admin/analytics"),
          api<Abuse>("/api/admin/abuse"),
          apiList<AuditRow>("/api/admin/audit?skip=0&limit=50"),
        ]);
        if (!cancelled) {
          setHealth(h);
          setAnalytics(a);
          setAbuse(b);
          setAudit(log.items);
          setAuditTotal(log.total);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load ops");
        }
      }
    }
    void boot();
    return () => {
      cancelled = true;
    };
  }, []);

  const usage = analytics?.usage ?? {};
  const funnel = analytics?.invite_funnel ?? {};
  const minted = funnel.minted ?? 0;
  const visible = audit.filter((row) =>
    filter === "all" ? true : String(row.action || "").startsWith(filter),
  );

  if (panel.type === "files") {
    return (
      <ScreenChrome
        kicker="ops"
        title="Top files"
        onBack={() => send({ type: "SHOW", panel: "overview" })}
      >
        {(analytics?.top_files ?? []).length === 0 ? (
          <p className="lede">No files yet.</p>
        ) : (
          <ul className="file-list">
            {(analytics?.top_files ?? []).map((file) => (
              <li key={file.id} className="file-row">
                <div className="file-head">
                  <h2>{file.filename}</h2>
                  <span className="chip">{file.downloads} hits</span>
                </div>
                <Button variant="outline" className="min-h-11" asChild>
                  <Link to={`/library?file=${file.id}`}>Open in library</Link>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </ScreenChrome>
    );
  }

  if (panel.type === "audit") {
    return (
      <ScreenChrome
        kicker="ops"
        title="Event log"
        lede="Read-only. Passwords and tokens are not stored here."
        onBack={() => send({ type: "SHOW", panel: "overview" })}
      >
      <div className="row-actions">
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={() =>
            void downloadAuthorized(
              "/api/admin/audit/export?format=csv",
              "audit.csv",
            )
          }
        >
          Audit CSV
        </Button>
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={() =>
            void downloadAuthorized(
              "/api/admin/audit/export?format=json",
              "audit.json",
            )
          }
        >
          Audit JSON
        </Button>
      </div>
      <div className="chip-row">
        {AUDIT_FILTERS.map((item) => (
          <Button
            key={item}
            type="button"
            size="sm"
            variant={filter === item ? "default" : "outline"}
            className="min-h-11"
            onClick={() => setFilter(item)}
          >
            {item}
          </Button>
        ))}
      </div>
      {visible.length === 0 ? (
        <p className="lede">No events in this filter.</p>
      ) : (
        <ul className="file-list">
          {visible.map((row, index) => (
            <li key={`${row.created_at}-${index}`} className="file-row">
              <p className="login-kicker">{row.action}</p>
              <p className="lede">
                {row.username || "—"} · {row.ip_address || "—"} ·{" "}
                {row.details || ""}
              </p>
              <p className="lede">{relativeTime(row.created_at)}</p>
            </li>
          ))}
        </ul>
      )}
      {audit.length < auditTotal ? (
        <p className="lede">Showing {audit.length} of {auditTotal}.</p>
      ) : null}
      </ScreenChrome>
    );
  }

  return (
    <ScreenChrome
      kicker="ops"
      title="Analytics"
      lede="Live counts from origin. No tokens or object keys."
      onBack={onHub}
      backLabel="Staff"
    >
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="chip-row">
        <span className="chip">redis {health?.redis?.ok ? "up" : "down"}</span>
        <span className="chip">
          {health?.storage?.backend ?? "storage"} {health?.storage?.ok ? "up" : "down"}
        </span>
        <span className="chip">{health?.status ?? "unknown"}</span>
      </div>
      <Sparkline
        values={(analytics?.series?.uploads ?? []).map((row) => row.files)}
        label="uploads · 14d"
      />
      <div className="meter-stack">
        <AsciiMeter
          label="invite conversion"
          ratio={(funnel.conversion_pct ?? 0) / 100}
          detail={`${funnel.conversion_pct ?? 0}% · ${funnel.used ?? 0}/${minted} used`}
        />
        <AsciiMeter
          label="people"
          ratio={
            usage.users_total
              ? (usage.users_active ?? 0) / usage.users_total
              : 0
          }
          detail={`${usage.users_active ?? analytics?.active_users ?? 0}/${
            usage.users_total ?? "—"
          } active`}
        />
        <AsciiMeter
          label="garage disk"
          ratio={meterRatio(
            usage.garage_used_bytes ?? health?.storage?.used_bytes,
            usage.garage_assigned_bytes ?? health?.storage?.assigned_bytes,
          )}
          tone={meterTone(
            meterRatio(
              usage.garage_used_bytes ?? health?.storage?.used_bytes,
              usage.garage_assigned_bytes ?? health?.storage?.assigned_bytes,
            ),
          )}
          detail={`${fmtBytes(usage.garage_used_bytes ?? health?.storage?.used_bytes ?? 0)} / ${fmtBytes(usage.garage_assigned_bytes ?? health?.storage?.assigned_bytes ?? 0)} assigned`}
        />
      </div>
      <p className="lede">
        {usage.files ?? analytics?.total_files ?? 0} files ·{" "}
        {fmtBytes(usage.storage_bytes ?? analytics?.total_storage_bytes ?? 0)} ·{" "}
        {usage.downloads ?? analytics?.total_downloads ?? 0} downloads. Blocks{" "}
        {abuse?.redis_blocks?.length ?? 0}.
      </p>
      <div className="row-actions">
        <Button
          className="min-h-11"
          onClick={() => send({ type: "SHOW", panel: "audit" })}
        >
          Event log
        </Button>
        <Button
          variant="outline"
          className="min-h-11"
          onClick={() => send({ type: "SHOW", panel: "files" })}
        >
          Top files
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="min-h-11"
          onClick={() =>
            void downloadAuthorized(
              "/api/admin/analytics/export?format=csv",
              "analytics.csv",
            )
          }
        >
          CSV
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="min-h-11"
          onClick={() =>
            void downloadAuthorized(
              "/api/admin/analytics/export?format=json",
              "analytics.json",
            )
          }
        >
          JSON
        </Button>
      </div>
    </ScreenChrome>
  );
}
