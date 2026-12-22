export const star4 = (cx, cy, outer, inner) =>
  `M${cx} ${cy - outer} Q${cx + inner * 0.65} ${cy - inner * 0.65} ${cx + outer} ${cy} Q${cx + inner * 0.65} ${cy + inner * 0.65} ${cx} ${cy + outer} Q${cx - inner * 0.65} ${cy + inner * 0.65} ${cx - outer} ${cy} Q${cx - inner * 0.65} ${cy - inner * 0.65} ${cx} ${cy - outer} Z`;

export const snowflake = (cx, cy, r, sw = 1.6) => {
  const d = r * 0.707;
  const t = r * 0.52;
  const w = r * 0.28;
  return `<g stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">
    <path d="M${cx} ${cy - r} V${cy + r} M${cx - r} ${cy} H${cx + r} M${cx - d} ${cy - d} L${cx + d} ${cy + d} M${cx + d} ${cy - d} L${cx - d} ${cy + d}" />
    <path d="M${cx - w} ${cy - t - w * 0.6} L${cx} ${cy - t} L${cx + w} ${cy - t - w * 0.6} M${cx - w} ${cy + t + w * 0.6} L${cx} ${cy + t} L${cx + w} ${cy + t + w * 0.6} M${cx - t - w * 0.6} ${cy - w} L${cx - t} ${cy} L${cx - t - w * 0.6} ${cy + w} M${cx + t + w * 0.6} ${cy - w} L${cx + t} ${cy} L${cx + t + w * 0.6} ${cy + w}" stroke-width="${(sw * 0.72).toFixed(2)}" />
  </g>`;
};
