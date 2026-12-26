export interface YetiMascotProps {
  size?: "sm" | "md" | "lg";
  title?: string;
}

const ARM_PATH =
  "M14 70 L18 76 L12 82 L20 86 L18 94 L28 96 L30 104 L38 104 L42 112 L52 110 L58 98 L56 82 L52 72 L46 68 L42 60 L34 64 L28 60 L22 64 Z";
const HAND_PATH =
  "M13 63 Q8 59 9 52 Q6 46 11 43 Q12 37 17 38 Q20 33 25 37 Q31 37 30 43 Q34 49 29 55 Q26 63 19 64 Z";
const ARM_FUR_STROKES = "M24 90 L34 80 M36 98 L44 88 M30 74 L36 70";
const HAND_LINES = "M15 43 L16 49 M22 38 L22 45";

/** One arm in left-arm coordinates; the right arm mirrors it. */
function Arm({ side }: { side: "left" | "right" }) {
  const mirror = side === "right" ? "matrix(-1 0 0 1 200 0)" : undefined;
  return (
    <g className={`meltdown-yeti__arm meltdown-yeti__arm--${side}`}>
      <g transform={mirror}>
        <path className="meltdown-yeti__arm-fur" d={ARM_PATH} />
        <path className="meltdown-yeti__fur-stroke" d={ARM_FUR_STROKES} />
        <g className="meltdown-yeti__hands">
          <path className="meltdown-yeti__hand" d={HAND_PATH} />
          <path className="meltdown-yeti__hand-line" d={HAND_LINES} />
        </g>
      </g>
    </g>
  );
}

export function YetiMascot({
  size = "md",
  title = "Meltdown the happy yeti",
}: YetiMascotProps) {
  return (
    <svg
      className={`meltdown-yeti meltdown-yeti--${size}`}
      viewBox="0 0 200 210"
      role="img"
      xmlns="http://www.w3.org/2000/svg"
    >
      <title>{title}</title>
      <g className="meltdown-yeti__bob">
        <g className="meltdown-yeti__arms">
          <Arm side="left" />
          <Arm side="right" />
        </g>
        <path
          className="meltdown-yeti__body"
          d="M56 92 L48 108 L52 112 L44 126 L49 130 L43 146 L48 150 L44 164 L50 168 L46 182 L53 186 L50 196 L66 196 L72 190 L78 194 L86 190 L92 194 L98 172 L100 166 L102 172 L108 194 L114 190 L122 194 L128 190 L134 196 L150 196 L147 186 L154 182 L150 168 L156 164 L152 150 L157 146 L151 130 L156 126 L148 112 L152 108 L144 92 Z"
        />
        <path
          className="meltdown-yeti__fur-strokes"
          d="M60 120 L68 110 M72 140 L82 126 M64 160 L72 150 M88 118 L92 108 M96 142 L100 130 M112 120 L116 112 M122 146 L130 132 M132 122 L140 112 M128 168 L136 158 M82 168 L88 160 M110 158 L114 150"
        />
        <g className="meltdown-yeti__feet">
          <path
            className="meltdown-yeti__foot"
            d="M34 199 Q32 189 42 187 Q48 183 54 187 Q60 184 66 188 Q78 189 80 197 Q80 205 70 206 L44 206 Q34 206 34 199 Z"
          />
          <path
            className="meltdown-yeti__foot"
            d="M166 199 Q168 189 158 187 Q152 183 146 187 Q140 184 134 188 Q122 189 120 197 Q120 205 130 206 L156 206 Q166 206 166 199 Z"
          />
        </g>
        <path
          className="meltdown-yeti__head"
          d="M62 40 L52 36 L58 30 L54 24 L64 24 L66 18 L76 22 L82 14 L90 20 L96 14 L100 6 L108 4 L106 14 L112 18 L122 14 L124 22 L134 22 L138 30 L146 34 L142 42 L148 52 L144 60 L148 70 L142 78 L144 88 L136 92 L132 100 L124 96 L118 104 L110 98 L100 106 L90 98 L82 104 L76 96 L68 100 L64 92 L56 88 L58 78 L52 70 L56 60 L50 52 L56 44 Z"
        />
        <path
          className="meltdown-yeti__face"
          d="M67 66 Q67 40 100 40 Q133 40 133 66 Q133 92 100 92 Q67 92 67 66 Z"
        />
        <path
          className="meltdown-yeti__fringe"
          d="M62 38 L70 50 L77 43 L85 51 L93 43 L100 50 L107 43 L115 51 L123 43 L130 50 L138 38 Q100 28 62 38 Z"
        />
        <path
          className="meltdown-yeti__fringe-line"
          d="M70 50 L77 43 L85 51 L93 43 L100 50 L107 43 L115 51 L123 43 L130 50"
        />
        <path
          className="meltdown-yeti__blush"
          d="M70 68 L73 71 M74 67 L77 70 M123 70 L126 67 M127 71 L130 68"
        />
        <path
          className="meltdown-yeti__eyes meltdown-yeti__eye"
          d="M76 63 Q83 54 90 63"
        />
        <path
          className="meltdown-yeti__eyes meltdown-yeti__eye"
          d="M110 63 Q117 54 124 63"
        />
        <g className="meltdown-yeti__mouth-group">
          <path
            className="meltdown-yeti__mouth"
            d="M83 68 Q100 73 117 68 Q116 91 100 91 Q84 91 83 68 Z"
          />
          <path
            className="meltdown-yeti__tongue"
            d="M91 85 Q100 77 109 85 Q106 90 100 90 Q94 90 91 85 Z"
          />
          <g className="meltdown-yeti__fangs">
            <path
              className="meltdown-yeti__fang"
              d="M87 69.5 L92.5 70.5 L89.5 77 Z"
            />
            <path
              className="meltdown-yeti__fang"
              d="M107.5 70.5 L113 69.5 L110.5 77 Z"
            />
          </g>
        </g>
      </g>
    </svg>
  );
}
