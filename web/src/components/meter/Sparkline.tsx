import { sparkArea, sparkPath } from "@/lib/spark";

const WIDTH = 320;
const HEIGHT = 88;

type SparklineProps = {
  values: number[];
  label: string;
};

export function Sparkline({ values, label }: SparklineProps) {
  if (values.length === 0) {
    return null;
  }
  const area = sparkArea(values, WIDTH, HEIGHT);
  const line = sparkPath(values, WIDTH, HEIGHT);
  return (
    <figure className="spark">
      <figcaption className="login-kicker">{label}</figcaption>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={label}
        preserveAspectRatio="none"
      >
        <path className="spark-area" d={area} />
        <path className="spark-line" d={line} pathLength={1} />
      </svg>
    </figure>
  );
}
