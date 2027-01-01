/** The sign-in illustration uses fictional equipment and floor plans. */
export default function Blueprint() {
  return (
    <svg
      viewBox="0 0 640 610"
      fill="none"
      aria-hidden="true"
      className="blueprint"
    >
      <defs>
        <pattern id="fine" width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M24 0H0V24" stroke="#aac2ef" strokeWidth=".75" />
        </pattern>
        <linearGradient id="sheet" x2=".87" y2="1">
          <stop stopColor="white" />
          <stop offset="1" stopColor="#ebf4ff" />
        </linearGradient>
        <linearGradient id="ink" x2="1" y2=".9">
          <stop stopColor="#638fe7" />
          <stop offset="1" stopColor="#1557d3" />
        </linearGradient>
        <filter id="shadow" x="-50%" y="-50%" width="200%" height="220%">
          <feDropShadow
            dx="4"
            dy="19"
            stdDeviation="18"
            floodColor="#365aa9"
            floodOpacity=".2"
          />
        </filter>
        <g id="plan">
          <rect
            width="385"
            height="290"
            rx="4"
            fill="url(#sheet)"
            stroke="#7ea5ea"
            strokeWidth="1.4"
          />
          <rect
            x="12"
            y="12"
            width="361"
            height="266"
            stroke="#739ae4"
            fill="url(#fine)"
          />
          <path
            d="M12 246H373M104 246V278M273 246V278M321 246V278M26 258h61m-61 7h37m60-7h90m-90 7h111m51-7h26m-26 7h20"
            stroke="#658cda"
            strokeWidth="2"
          />
          <path
            d="M24 42H361M24 217H361M54 24V234M329 24V234M190 24V234M24 135H361"
            stroke="#729ee9"
            strokeDasharray="8 4"
          />
          {[54, 190, 329].map((x) => (
            <g key={x}>
              {[42, 135, 217].map((y) => (
                <rect
                  key={y}
                  x={x - 4}
                  y={y - 4}
                  width="8"
                  height="8"
                  fill="#2762cc"
                />
              ))}
            </g>
          ))}
          <path
            d="M54 135H190V42M54 188v29h275V42H54v116M121 135v82M190 217v-34m0-28v-20h72m29 0h38"
            stroke="#326ad6"
            strokeWidth="5"
          />
          <path
            d="M54 160h28a28 28 0 0 1-28 28M190 155h27a27 27 0 0 1-27 27m72-47v-28a28 28 0 0 1 28 28M75 75h93v30H75zM216 160h87v36h-87z"
            stroke="#326ad6"
            strokeWidth="1.4"
          />
          {[0, 1, 2, 3, 4, 5, 6, 7].map((j) => (
            <path d={"M" + (75 + j * 11) + " 75v30"} key={j} stroke="#5983da" />
          ))}
          {[230, 289].map((x) => (
            <g key={x} stroke="#386dcd" strokeWidth="1.5">
              <circle cx={x} cy="83" r="21" />
              <circle cx={x} cy="83" r="14" />
              <path d={"M" + (x - 25) + " 83h50m-25 -25v50"} />
            </g>
          ))}
          <path d="M218 176h85M260 161v35M72 152h31v43H72z" stroke="#527bd0" />
        </g>
      </defs>
      <g stroke="#8aabe8" strokeDasharray="4 6">
        <path d="M35 230L605 515M35 416L605 131M65 160V440M578 157V440M280 32V565M35 275L596 555" />
      </g>
      {[194, 99, 0].map((offset, i) => (
        <g key={i} filter="url(#shadow)">
          <g transform={"matrix(.76 .38 -.76 .38 283 " + (65 + offset) + ")"}>
            <use href="#plan" />
            {i === 0 && (
              <rect width="385" height="290" fill="url(#ink)" opacity=".85" />
            )}
            <text
              x="331"
              y="267"
              fill={i === 0 ? "white" : "#2257b8"}
              fontSize="15"
              fontWeight="700"
            >
              A-0{3 - i}
            </text>
            {i === 2 && (
              <g stroke="#255eca" strokeWidth="1.6">
                <path d="M54 0V-34M329 0V-34M54 -23H329M49 -18l10 -10M324 -18l10 -10M388 42h34M388 217h34M410 42v175M405 47l10-10M405 222l10-10" />
                <rect
                  x="201"
                  y="52"
                  width="115"
                  height="65"
                  rx="4"
                  fill="#366bfa"
                  opacity=".14"
                />
              </g>
            )}
          </g>
        </g>
      ))}
      {[
        [424, 191, "18"],
        [259, 268, "19"],
      ].map(([x, y, n]) => (
        <g key={n} transform={"translate(" + x + " " + y + ")"}>
          <ellipse rx="20" ry="9" fill="#3f77db" opacity=".21" />
          <path d="M0 0V-39" stroke="#215fe7" strokeWidth="2" />
          <circle
            cy="-40"
            r="24"
            fill="#1e59d7"
            stroke="white"
            strokeWidth="4"
          />
          <text
            y="-34"
            fill="white"
            fontWeight="650"
            textAnchor="middle"
            fontSize="18"
          >
            {n}
          </text>
        </g>
      ))}
    </svg>
  );
}
