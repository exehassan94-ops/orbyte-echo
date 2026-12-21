// Static instrument illustration. No WebGL or live audio is needed for the smoke shell.
const bars = Array.from({ length: 75 }, (_, i) => {
  const x = (i - 37) * 5;
  const peak = Math.exp(-(x * x) / 6800);
  const y = 2 + peak * (8 + 54 * Math.cos(x / 22) ** 4 + 18 * Math.cos(x * 0.42) ** 2);
  return <path key={i} d={`M${x} -${y.toFixed(2)}V${y.toFixed(2)}`} />;
});
export default function Core() {
  return (
    <svg
      className="core"
      viewBox="-340 -300 680 600"
      fill="none"
      stroke="currentColor"
      aria-hidden="true"
    >
      <defs>
        <pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r=".8" fill="currentColor" stroke="none" />
        </pattern>
        <g id="cross">
          <path d="M-5 0H5M0 -5V5" />
        </g>
        <g id="shell">
          <circle r="199" strokeWidth="36" stroke="var(--color-charcoal)" />
          <circle r="213" strokeOpacity=".52" />
          <circle r="209" strokeWidth="5" strokeDasharray="1 4" opacity=".58" />
          <circle r="197" strokeWidth="14" strokeDasharray="91 3 3 3" strokeOpacity=".21" />
          <circle r="185" strokeWidth="4" strokeOpacity=".7" strokeDasharray="46 10 1 4" />
          <circle r="176" strokeOpacity=".42" />
        </g>
      </defs>
      <rect
        x="-332"
        y="-284"
        width="664"
        height="568"
        fill="url(#dots)"
        opacity=".17"
        stroke="none"
      />
      <g opacity=".38">
        <path d="M-336 0H336M0 -286V286" strokeDasharray="2 6" />
        <circle r="257" strokeDasharray="2 6" />
        <circle r="237" opacity=".52" />
        {[-1, 1].flatMap((x) =>
          [-1, 1].map((y) => <use key={x + ',' + y} href="#cross" x={x * 294} y={y * 248} />),
        )}
      </g>
      <g transform="rotate(-29)">
        <ellipse rx="323" ry="96" stroke="var(--color-lime)" opacity=".7" />
        <circle cx="323" r="4" fill="var(--color-lime)" stroke="none" />
        <circle cx="-323" r="4" fill="var(--color-lime)" stroke="none" />
      </g>
      <g transform="rotate(32)">
        <ellipse rx="298" ry="137" opacity=".45" />
        <circle cx="-298" r="3" fill="currentColor" />
      </g>
      <circle r="217" fill="var(--color-charcoal)" strokeOpacity=".42" />
      <g transform="rotate(-28)">
        {Array.from({ length: 41 }, (_, i) => (
          <ellipse key={i} rx={5 + i * 4} ry="170" strokeOpacity=".24" strokeWidth=".8" />
        ))}
      </g>
      <g transform="rotate(62)">
        {Array.from({ length: 25 }, (_, i) => (
          <ellipse key={i} rx={4 + i * 7} ry="170" strokeOpacity=".16" strokeWidth=".75" />
        ))}
      </g>
      <use href="#shell" />
      <g stroke="var(--color-lime)" className="dial">
        <circle r="222" strokeDasharray="143 16 9 70 4 5 3 215" strokeWidth="3" />
        <circle r="197" strokeWidth="14" strokeDasharray="3 3 3 3 3 3 3 390" />
      </g>
      <circle r="116" fill="var(--color-charcoal)" strokeOpacity=".55" />
      <circle r="110" strokeDasharray="1 3" opacity=".7" />
      <circle r="99" strokeWidth="8" strokeOpacity=".12" />
      <circle r="88" strokeOpacity=".42" />
      <path d="M-206 0H206" stroke="var(--color-charcoal)" strokeWidth="20" />
      <g stroke="var(--color-lime)" strokeLinecap="round" strokeWidth="3">
        {bars}
      </g>
      <g transform="rotate(-29)" stroke="var(--color-lime)">
        <path d="M-323 0a323 96 0 0 0 646 0" strokeOpacity=".85" />
        <circle cx="115" cy="89.7" r="4" fill="var(--color-lime)" />
      </g>
      <g strokeOpacity=".65">
        <path d="M-311 -208h126l44 44M311 208H185l-44-44" />
        <circle cx="-141" cy="-164" r="3" />
        <circle cx="141" cy="164" r="3" />
      </g>
      <g fill="currentColor" stroke="none" fontSize="12" letterSpacing="2" fontFamily="monospace">
        <text x="-311" y="-218">
          FIG. 01
        </text>
        <text textAnchor="end" x="311" y="229">
          ECHO CORE
        </text>
      </g>
    </svg>
  );
}
