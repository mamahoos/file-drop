import { asciiBar, type MeterTone } from "@/lib/ascii-meter";

type AsciiMeterProps = {
  label: string;
  ratio?: number | null;
  detail?: string;
  indeterminate?: boolean;
  width?: number;
  tone?: MeterTone;
};

export function AsciiMeter({
  label,
  ratio,
  detail,
  indeterminate = false,
  width = 16,
  tone = "ok",
}: AsciiMeterProps) {
  const bounded = ratio == null ? null : Math.min(1, Math.max(0, ratio));
  const pct = bounded == null ? undefined : Math.round(bounded * 100);
  const toneClass = tone === "ok" ? "" : ` is-${tone}`;
  return (
    <div
      className={`ascii-meter${indeterminate ? " is-busy" : ""}${toneClass}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={indeterminate ? undefined : pct}
      aria-valuetext={detail}
      style={{ ["--meter" as string]: `${pct ?? 0}%` }}
    >
      <p className="login-kicker">{label}</p>
      <pre
        className="ascii-track"
        aria-hidden="true"
        style={{ ["--meter" as string]: `${pct ?? 0}%` }}
      >
        <span className="ascii-fill">
          {indeterminate ? "░▒▓█▓▒░░░░░░░░░░░░" : asciiBar(bounded ?? 0, width)}
        </span>
      </pre>
      {detail ? <p className="lede">{detail}</p> : null}
    </div>
  );
}
