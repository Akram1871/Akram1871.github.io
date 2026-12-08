import React, { useMemo } from 'react';

function lerpColor(c1, c2, t) {
  const clamped = Math.max(0, Math.min(1, t));
  const r = Math.round(c1[0] + (c2[0] - c1[0]) * clamped);
  const g = Math.round(c1[1] + (c2[1] - c1[1]) * clamped);
  const b = Math.round(c1[2] + (c2[2] - c1[2]) * clamped);
  return `rgb(${r}, ${g}, ${b})`;
}

export function getHeatmapCellColors(value, mode, scaleMax) {
  const safeMax = scaleMax > 1e-6 ? scaleMax : 1;

  if (mode === 'input') {
    const t = Math.max(0, Math.min(1, value));
    const bg = lerpColor([241, 245, 249], [29, 78, 216], t);
    const fg = t > 0.55 ? '#ffffff' : '#1e293b';
    return { bg, fg };
  }

  if (mode === 'relu') {
    const t = Math.max(0, Math.min(1, value / safeMax));
    const bg = lerpColor([248, 250, 252], [16, 185, 129], t);
    const fg = t > 0.55 ? '#ffffff' : '#0f172a';
    return { bg, fg };
  }

  if (mode === 'pool') {
    const t = Math.max(0, Math.min(1, value / safeMax));
    const bg = lerpColor([248, 250, 252], [139, 92, 246], t);
    const fg = t > 0.52 ? '#ffffff' : '#0f172a';
    return { bg, fg };
  }

  // 'diverging': negative coral red <- neutral slate-white -> positive royal blue
  const norm = Math.max(-1, Math.min(1, value / safeMax));
  if (norm >= 0) {
    const bg = lerpColor([248, 250, 252], [37, 99, 235], norm);
    const fg = norm > 0.55 ? '#ffffff' : '#0f172a';
    return { bg, fg };
  }
  const bg = lerpColor([248, 250, 252], [239, 68, 68], Math.abs(norm));
  const fg = Math.abs(norm) > 0.55 ? '#ffffff' : '#0f172a';
  return { bg, fg };
}

/**
 * Compact or interactive 2D tensor heatmap with optional receptive-field overlay.
 */
export default function HeatmapCanvas({
  data,
  mode = 'diverging',
  cellSize = 18,
  showValues = false,
  highlightRect = null,
  activeCell = null,
  onHoverCell = null,
  onClickCell = null,
  maxAbs = null
}) {
  const rows = Array.isArray(data) ? data.length : 0;
  const cols = rows > 0 && Array.isArray(data[0]) ? data[0].length : 0;

  const scaleMax = useMemo(() => {
    if (typeof maxAbs === 'number' && maxAbs > 0) return maxAbs;
    let m = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const v = Math.abs(Number(data[r][c]) || 0);
        if (v > m) m = v;
      }
    }
    return m > 1e-6 ? m : 1;
  }, [data, rows, cols, maxAbs]);

  if (rows === 0 || cols === 0) return null;

  const isClickable = Boolean(onClickCell || onHoverCell);

  return (
    <div
      className="ml-heatmap-wrap"
      onMouseLeave={() => onHoverCell && onHoverCell(null)}
    >
      <div
        className="ml-heatmap-grid"
        style={{
          gridTemplateColumns: `repeat(${cols}, ${cellSize}px)`,
          gridAutoRows: `${cellSize}px`
        }}
      >
        {data.map((rowArr, r) =>
          rowArr.map((rawVal, c) => {
            const val = Number(rawVal) || 0;
            const { bg, fg } = getHeatmapCellColors(val, mode, scaleMax);
            const isActive =
              activeCell && activeCell.row === r && activeCell.col === c;
            const fontSize = cellSize >= 32 ? '11px' : cellSize >= 24 ? '9px' : '8px';

            return (
              <div
                key={`${r}-${c}`}
                className={`ml-heatmap-cell ${isClickable ? 'is-clickable' : ''} ${
                  isActive ? 'is-active' : ''
                }`}
                style={{
                  width: `${cellSize}px`,
                  height: `${cellSize}px`,
                  backgroundColor: bg,
                  color: fg,
                  fontSize
                }}
                onMouseEnter={() => onHoverCell && onHoverCell({ row: r, col: c, value: val })}
                onClick={() => onClickCell && onClickCell({ row: r, col: c, value: val })}
                title={`[${r}, ${c}] = ${val.toFixed(2)}`}
              >
                {showValues ? (Math.abs(val) < 0.05 && val !== 0 ? val.toFixed(2) : val.toFixed(1)) : ''}
              </div>
            );
          })
        )}
      </div>

      {highlightRect && (
        <div
          className="ml-receptive-overlay"
          style={{
            left: `${highlightRect.col * cellSize}px`,
            top: `${highlightRect.row * cellSize}px`,
            width: `${(highlightRect.colSpan ?? highlightRect.size) * cellSize}px`,
            height: `${(highlightRect.rowSpan ?? highlightRect.size) * cellSize}px`
          }}
        />
      )}
    </div>
  );
}
