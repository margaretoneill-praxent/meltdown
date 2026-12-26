import "./YetiMascot.css";

export interface YetiMascotProps {
  size?: "sm" | "md" | "lg";
  title?: string;
}

/**
 * Happy yeti mascot as inline SVG. All colors come from `--meltdown-*`
 * palette properties through YetiMascot.css classes (Req 3.5, 3.4). The face
 * is the dominant silhouette so the artwork stays recognizable at favicon size.
 */
export function YetiMascot({
  size = "md",
  title = "Meltdown the happy yeti",
}: YetiMascotProps) {
  return (
    <svg
      className={`meltdown-yeti meltdown-yeti--${size}`}
      viewBox="0 0 100 100"
      role="img"
      xmlns="http://www.w3.org/2000/svg"
    >
      <title>{title}</title>
      <g className="meltdown-yeti__bob">
        <path className="meltdown-yeti__horn" d="M26 30 L20 10 L38 24 Z" />
        <path className="meltdown-yeti__horn" d="M74 30 L80 10 L62 24 Z" />
        <circle className="meltdown-yeti__fur" cx="50" cy="56" r="40" />
        <circle className="meltdown-yeti__fur" cx="14" cy="60" r="9" />
        <circle className="meltdown-yeti__fur" cx="86" cy="60" r="9" />
        <ellipse
          className="meltdown-yeti__face"
          cx="50"
          cy="52"
          rx="30"
          ry="26"
        />
        <circle className="meltdown-yeti__cheek" cx="30" cy="60" r="6" />
        <circle className="meltdown-yeti__cheek" cx="70" cy="60" r="6" />
        <ellipse className="meltdown-yeti__eye" cx="39" cy="46" rx="4" ry="5" />
        <ellipse className="meltdown-yeti__eye" cx="61" cy="46" rx="4" ry="5" />
        <path className="meltdown-yeti__mouth" d="M36 58 Q50 78 64 58 Z" />
        <path
          className="meltdown-yeti__tongue"
          d="M43 68 Q50 74 57 68 Q50 64 43 68 Z"
        />
        <g className="meltdown-yeti__snowflake">
          <path d="M88 76 L88 94 M80 85 L96 85 M82 79 L94 91 M94 79 L82 91" />
        </g>
      </g>
    </svg>
  );
}
