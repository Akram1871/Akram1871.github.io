import React, { useMemo } from 'react';

const FN_META = {
  step: {
    label: 'Step Function',
    expr: 'f(z) = 1 if z > 0 else 0',
    range: 'Range: {0, 1}',
    fn: (z) => (z > 0 ? 1 : 0),
    deriv: () => 0,
    yMin: -0.25,
    yMax: 1.25
  },
  sigmoid: {
    label: 'Sigmoid',
    expr: 'f(z) = 1 / (1 + e^-z)',
    range: 'Range: (0, 1)',
    fn: (z) => 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, z)))),
    deriv: (z) => {
      const s = 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, z))));
      return s * (1 - s);
    },
    yMin: -0.15,
    yMax: 1.15
  },
  relu: {
    label: 'ReLU',
    expr: 'f(z) = max(0, z)',
    range: 'Range: [0, infinity)',
    fn: (z) => Math.max(0, z),
    deriv: (z) => (z > 0 ? 1 : 0),
    yMin: -0.6,
    yMax: 5.2
  },
  tanh: {
    label: 'Hyperbolic Tangent (Tanh)',
    expr: 'f(z) = tanh(z)',
    range: 'Range: (-1, 1)',
    fn: (z) => Math.tanh(z),
    deriv: (z) => 1 - Math.tanh(z) ** 2,
    yMin: -1.25,
    yMax: 1.25
  }
};

/**
 * Clean native SVG Activation Function plot with optional derivative and live z marker.
 */
export default function ActivationPlot({
  type = 'sigmoid',
  currentZ = null,
  showDerivative = false,
  height = 160
}) {
  const meta = FN_META[type] || FN_META.sigmoid;
  const width = 360;
  const padL = 36;
  const padR = 14;
  const padT = 14;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const xMin = -5;
  const xMax = 5;

  const toX = (x) => padL + ((x - xMin) / (xMax - xMin)) * plotW;
  const toY = (y) => {
    const clamped = Math.max(meta.yMin, Math.min(meta.yMax, y));
    return padT + plotH - ((clamped - meta.yMin) / (meta.yMax - meta.yMin)) * plotH;
  };

  const { mainPoints, derivPoints } = useMemo(() => {
    const pts = [];
    const dPts = [];
    const steps = 100;
    for (let i = 0; i <= steps; i++) {
      const z = xMin + (i / steps) * (xMax - xMin);
      const val = meta.fn(z);
      const dVal = meta.deriv(z);
      pts.push(`${toX(z).toFixed(1)},${toY(val).toFixed(1)}`);
      dPts.push(`${toX(z).toFixed(1)},${toY(dVal).toFixed(1)}`);
    }
    return {
      mainPoints: pts.join(' '),
      derivPoints: dPts.join(' ')
    };
  }, [type, height]);

  const hasMarker = typeof currentZ === 'number' && !Number.isNaN(currentZ);
  const clampedZ = hasMarker ? Math.max(xMin, Math.min(xMax, currentZ)) : 0;
  const markerYVal = hasMarker ? meta.fn(currentZ) : 0;
  const mx = toX(clampedZ);
  const my = toY(markerYVal);

  const zeroY = toY(0);
  const zeroX = toX(0);

  return (
    <div>
      <div className="ml-svg-stage">
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${meta.label} graph`}>
          {/* Faint Grid */}
          {[-4, -2, 0, 2, 4].map((tick) => (
            <line
              key={`gx-${tick}`}
              x1={toX(tick)}
              y1={padT}
              x2={toX(tick)}
              y2={padT + plotH}
              stroke="var(--color-border)"
              strokeWidth="1"
              strokeDasharray={tick === 0 ? undefined : '3 3'}
            />
          ))}
          <line
            x1={padL}
            y1={zeroY}
            x2={padL + plotW}
            y2={zeroY}
            stroke="var(--color-text-muted)"
            strokeOpacity="0.45"
            strokeWidth="1"
          />
          <line
            x1={zeroX}
            y1={padT}
            x2={zeroX}
            y2={padT + plotH}
            stroke="var(--color-text-muted)"
            strokeOpacity="0.45"
            strokeWidth="1"
          />

          {/* Derivative Curve */}
          {showDerivative && (
            <polyline
              fill="none"
              stroke="#f59e0b"
              strokeWidth="1.75"
              strokeDasharray="4 3"
              points={derivPoints}
            />
          )}

          {/* Main Activation Curve */}
          {type === 'step' ? (
            <g stroke="#2563eb" strokeWidth="2.5" fill="none">
              <line x1={toX(xMin)} y1={toY(0)} x2={toX(0)} y2={toY(0)} />
              <line
                x1={toX(0)}
                y1={toY(0)}
                x2={toX(0)}
                y2={toY(1)}
                strokeDasharray="3 3"
                strokeWidth="1.5"
              />
              <line x1={toX(0)} y1={toY(1)} x2={toX(xMax)} y2={toY(1)} />
            </g>
          ) : (
            <polyline
              fill="none"
              stroke="#2563eb"
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={mainPoints}
            />
          )}

          {/* Axis Labels */}
          {[-4, -2, 0, 2, 4].map((tick) => (
            <text
              key={`tx-${tick}`}
              x={toX(tick)}
              y={height - 7}
              textAnchor="middle"
              fontSize="10"
              fill="var(--color-text-muted)"
            >
              {tick}
            </text>
          ))}
          <text
            x={padL - 6}
            y={toY(meta.yMax > 2 ? 4 : 1) + 4}
            textAnchor="end"
            fontSize="10"
            fill="var(--color-text-muted)"
          >
            {meta.yMax > 2 ? '4' : '1'}
          </text>
          <text
            x={padL - 6}
            y={zeroY + 4}
            textAnchor="end"
            fontSize="10"
            fill="var(--color-text-muted)"
          >
            0
          </text>
          {meta.yMin < -0.5 && (
            <text
              x={padL - 6}
              y={toY(-1) + 4}
              textAnchor="end"
              fontSize="10"
              fill="var(--color-text-muted)"
            >
              -1
            </text>
          )}

          {/* Live Marker */}
          {hasMarker && (
            <g>
              <line
                x1={mx}
                y1={zeroY}
                x2={mx}
                y2={my}
                stroke="#ef4444"
                strokeWidth="1.2"
                strokeDasharray="3 2"
              />
              <circle cx={mx} cy={my} r="5.5" fill="#ef4444" stroke="#ffffff" strokeWidth="1.5" />
            </g>
          )}
        </svg>
      </div>

      <div className="ml-formula-card">
        <div style={{ fontWeight: 700 }}>{meta.label}</div>
        <div className="ml-formula-expr">{meta.expr}</div>
        <div className="ml-formula-meta">
          {meta.range}
          {hasMarker && ` · Current: f(${currentZ.toFixed(2)}) = ${markerYVal.toFixed(3)}`}
        </div>
      </div>
    </div>
  );
}
