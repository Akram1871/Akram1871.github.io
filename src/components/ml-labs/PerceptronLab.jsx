import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Play, Pause, RotateCcw, StepForward, FastForward, Plus, Trash2 } from 'lucide-react';
import ActivationPlot from './shared/ActivationPlot';

const PRESETS = {
  and: [
    { x1: 0, x2: 0, target: 0 },
    { x1: 0, x2: 1, target: 0 },
    { x1: 1, x2: 0, target: 0 },
    { x1: 1, x2: 1, target: 1 }
  ],
  or: [
    { x1: 0, x2: 0, target: 0 },
    { x1: 0, x2: 1, target: 1 },
    { x1: 1, x2: 0, target: 1 },
    { x1: 1, x2: 1, target: 1 }
  ],
  nand: [
    { x1: 0, x2: 0, target: 1 },
    { x1: 0, x2: 1, target: 1 },
    { x1: 1, x2: 0, target: 1 },
    { x1: 1, x2: 1, target: 0 }
  ],
  custom: [
    { x1: 0.2, x2: 0.3, target: 0 },
    { x1: 0.3, x2: 0.8, target: 0 },
    { x1: 0.8, x2: 0.2, target: 1 },
    { x1: 0.9, x2: 0.9, target: 1 }
  ]
};

function evalActivation(type, z) {
  switch (type) {
    case 'step':
      return z > 0 ? 1 : 0;
    case 'sigmoid':
      return 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, z))));
    case 'relu':
      return Math.max(0, z);
    case 'tanh':
      return Math.tanh(z);
    default:
      return z > 0 ? 1 : 0;
  }
}

export default function PerceptronLab() {
  const [learningRate, setLearningRate] = useState(0.2);
  const [maxEpochs, setMaxEpochs] = useState(15);
  const [activation, setActivation] = useState('step');
  const [speed, setSpeed] = useState(4);
  const [presetKey, setPresetKey] = useState('and');
  const [dataset, setDataset] = useState(PRESETS.and);

  const [weights, setWeights] = useState([0, 0]);
  const [bias, setBias] = useState(0);
  const [epoch, setEpoch] = useState(0);
  const [sampleIndex, setSampleIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeView, setActiveView] = useState('boundary'); // 'boundary' | 'steps' | 'activation'
  const [lastSampleState, setLastSampleState] = useState(null);
  const [stepsLog, setStepsLog] = useState([
    {
      id: 0,
      type: 'info',
      title: 'Initialized (w1 = 0, w2 = 0, b = 0)',
      details: 'Use Step, Epoch, or Play to observe weight updates.'
    }
  ]);

  const canvasRef = useRef(null);
  const stateRef = useRef({
    weights,
    bias,
    epoch,
    sampleIndex,
    dataset,
    learningRate,
    maxEpochs,
    activation
  });

  stateRef.current = {
    weights,
    bias,
    epoch,
    sampleIndex,
    dataset,
    learningRate,
    maxEpochs,
    activation
  };

  const resetModel = useCallback(() => {
    setIsPlaying(false);
    setWeights([0, 0]);
    setBias(0);
    setEpoch(0);
    setSampleIndex(0);
    setLastSampleState(null);
    setStepsLog([
      {
        id: Date.now(),
        type: 'info',
        title: 'Weights reset to zero (w1 = 0, w2 = 0, b = 0)',
        details: 'Ready to train on current dataset.'
      }
    ]);
  }, []);

  const stepOneSample = useCallback(() => {
    const s = stateRef.current;
    if (s.dataset.length === 0) return false;
    if (s.epoch >= s.maxEpochs) {
      setIsPlaying(false);
      return false;
    }

    const pt = s.dataset[s.sampleIndex];
    const [w1, w2] = s.weights;
    const b = s.bias;

    const z = w1 * pt.x1 + w2 * pt.x2 + b;
    const rawY = evalActivation(s.activation, z);
    const error = pt.target - rawY;
    const needsUpdate = Math.abs(error) > 0.001;

    let nextW1 = w1;
    let nextW2 = w2;
    let nextB = b;

    if (needsUpdate) {
      const dw1 = s.learningRate * error * pt.x1;
      const dw2 = s.learningRate * error * pt.x2;
      const db = s.learningRate * error;
      nextW1 = Number((w1 + dw1).toFixed(4));
      nextW2 = Number((w2 + dw2).toFixed(4));
      nextB = Number((b + db).toFixed(4));
      setWeights([nextW1, nextW2]);
      setBias(nextB);
    }

    setLastSampleState({
      x1: pt.x1,
      x2: pt.x2,
      target: pt.target,
      z,
      y: rawY,
      error,
      updated: needsUpdate,
      sampleIndex: s.sampleIndex
    });

    const entry = {
      id: Date.now() + Math.random(),
      type: needsUpdate ? 'update' : 'info',
      title: `Epoch ${s.epoch + 1}, Sample ${s.sampleIndex + 1} ([${pt.x1}, ${pt.x2}] -> t=${pt.target})`,
      details: needsUpdate
        ? `z = (${w1.toFixed(2)}*${pt.x1}) + (${w2.toFixed(2)}*${pt.x2}) + ${b.toFixed(2)} = ${z.toFixed(
            3
          )} | y = ${rawY.toFixed(3)} | err = ${error.toFixed(3)} -> w=[${nextW1.toFixed(
            3
          )}, ${nextW2.toFixed(3)}], b=${nextB.toFixed(3)}`
        : `z = ${z.toFixed(3)} | y = ${rawY.toFixed(3)} | Error = ${error.toFixed(
            3
          )} (No update needed)`
    };

    setStepsLog((prev) => [...prev.slice(-39), entry]);

    const nextIdx = (s.sampleIndex + 1) % s.dataset.length;
    setSampleIndex(nextIdx);
    if (nextIdx === 0) {
      const nextEp = s.epoch + 1;
      setEpoch(nextEp);
      if (nextEp >= s.maxEpochs) {
        setIsPlaying(false);
      }
    }
    return true;
  }, []);

  const runOneEpoch = () => {
    setIsPlaying(false);
    const len = dataset.length;
    for (let i = 0; i < len; i++) {
      // Run synchronously using mutated local state simulation
      const s = stateRef.current;
      if (s.epoch >= s.maxEpochs) break;
      const pt = s.dataset[s.sampleIndex];
      const [w1, w2] = s.weights;
      const b = s.bias;
      const z = w1 * pt.x1 + w2 * pt.x2 + b;
      const rawY = evalActivation(s.activation, z);
      const error = pt.target - rawY;
      const needsUpdate = Math.abs(error) > 0.001;

      if (needsUpdate) {
        s.weights = [
          Number((w1 + s.learningRate * error * pt.x1).toFixed(4)),
          Number((w2 + s.learningRate * error * pt.x2).toFixed(4))
        ];
        s.bias = Number((b + s.learningRate * error).toFixed(4));
      }
      const nextIdx = (s.sampleIndex + 1) % s.dataset.length;
      s.sampleIndex = nextIdx;
      if (nextIdx === 0) s.epoch += 1;

      stateRef.current = { ...s };
      if (i === len - 1) {
        setWeights(s.weights);
        setBias(s.bias);
        setSampleIndex(s.sampleIndex);
        setEpoch(s.epoch);
        setLastSampleState({
          x1: pt.x1,
          x2: pt.x2,
          target: pt.target,
          z,
          y: rawY,
          error,
          updated: needsUpdate,
          sampleIndex: s.sampleIndex
        });
        setStepsLog((prev) => [
          ...prev.slice(-39),
          {
            id: Date.now() + Math.random(),
            type: 'update',
            title: `Completed Epoch ${s.epoch}`,
            details: `Updated state -> w1=${s.weights[0].toFixed(3)}, w2=${s.weights[1].toFixed(
              3
            )}, b=${s.bias.toFixed(3)}`
          }
        ]);
      }
    }
  };

  useEffect(() => {
    if (!isPlaying) return undefined;
    const delay = Math.max(120, 1100 - speed * 95);
    const id = setInterval(() => {
      const ok = stepOneSample();
      if (!ok) setIsPlaying(false);
    }, delay);
    return () => clearInterval(id);
  }, [isPlaying, speed, stepOneSample]);

  // Draw 2D Decision Boundary Canvas
  useEffect(() => {
    if (activeView !== 'boundary') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const minCoord = -0.5;
    const maxCoord = 1.5;

    const toPxX = (x) => ((x - minCoord) / (maxCoord - minCoord)) * W;
    const toPxY = (y) => H - ((y - minCoord) / (maxCoord - minCoord)) * H;

    // Decision regions grid
    const cols = 48;
    const rows = 48;
    const cellW = W / cols;
    const cellH = H / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x1 = minCoord + ((c + 0.5) / cols) * (maxCoord - minCoord);
        const x2 = maxCoord - ((r + 0.5) / rows) * (maxCoord - minCoord);
        const z = weights[0] * x1 + weights[1] * x2 + bias;
        const y = evalActivation(activation, z);

        let prob = y;
        if (activation === 'tanh') prob = (y + 1) / 2;
        if (activation === 'relu') prob = Math.min(1, Math.max(0, y));

        const alpha = 0.25 + Math.abs(prob - 0.5) * 0.45;
        ctx.fillStyle =
          prob >= 0.5 ? `rgba(16, 185, 129, ${alpha})` : `rgba(239, 68, 68, ${alpha})`;
        ctx.fillRect(c * cellW, r * cellH, cellW + 0.5, cellH + 0.5);
      }
    }

    // Subtle axes (x=0, y=0, x=1, y=1)
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(toPxX(0), 0);
    ctx.lineTo(toPxX(0), H);
    ctx.moveTo(0, toPxY(0));
    ctx.lineTo(W, toPxY(0));
    ctx.stroke();

    // Analytical linear boundary line: w1*x1 + w2*x2 + b = thresholdZ
    const thresholdZ = activation === 'relu' ? 0.5 : 0;
    const [w1, w2] = weights;
    if (Math.abs(w1) + Math.abs(w2) > 1e-4) {
      ctx.strokeStyle = '#1d4ed8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      if (Math.abs(w2) > 1e-4) {
        const yLeft = (thresholdZ - bias - w1 * minCoord) / w2;
        const yRight = (thresholdZ - bias - w1 * maxCoord) / w2;
        ctx.moveTo(toPxX(minCoord), toPxY(yLeft));
        ctx.lineTo(toPxX(maxCoord), toPxY(yRight));
      } else {
        const xLine = (thresholdZ - bias) / w1;
        ctx.moveTo(toPxX(xLine), 0);
        ctx.lineTo(toPxX(xLine), H);
      }
      ctx.stroke();
    }

    // Plot training samples
    dataset.forEach((pt, idx) => {
      const px = toPxX(pt.x1);
      const py = toPxY(pt.x2);
      const isActive = lastSampleState && lastSampleState.sampleIndex === idx;

      ctx.beginPath();
      ctx.arc(px, py, isActive ? 9 : 7, 0, Math.PI * 2);
      ctx.fillStyle = pt.target >= 0.5 ? '#10b981' : '#ef4444';
      ctx.fill();
      ctx.lineWidth = isActive ? 3 : 2;
      ctx.strokeStyle = isActive ? '#f59e0b' : '#ffffff';
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText(`(${pt.x1},${pt.x2})`, px + 10, py - 6);
    });
  }, [weights, bias, dataset, activation, activeView, lastSampleState]);

  const handlePreset = (key) => {
    setPresetKey(key);
    setDataset(PRESETS[key]);
    setIsPlaying(false);
    setWeights([0, 0]);
    setBias(0);
    setEpoch(0);
    setSampleIndex(0);
    setLastSampleState(null);
  };

  const handleCellChange = (idx, field, val) => {
    const num = parseFloat(val);
    setDataset((prev) =>
      prev.map((row, i) =>
        i === idx ? { ...row, [field]: Number.isNaN(num) ? 0 : num } : row
      )
    );
  };

  const handleAddRow = () => {
    setDataset((prev) => [...prev, { x1: 0.5, x2: 0.5, target: 1 }]);
  };

  const handleDeleteRow = (idx) => {
    if (dataset.length <= 2) return;
    setDataset((prev) => prev.filter((_, i) => i !== idx));
    setSampleIndex(0);
  };

  const edgeStroke = (w) => (w >= 0 ? '#2563eb' : '#ef4444');
  const edgeWidth = (w) => Math.min(5.5, 1.5 + Math.abs(w) * 2.2);

  return (
    <div className="ml-lab-grid">
      {/* Left Configuration Panel */}
      <div className="ml-lab-panel">
        <h3 className="ml-panel-title">Perceptron Parameters</h3>

        <div className="ml-controls-2col">
          <div className="ml-field">
            <label>Learning Rate (α)</label>
            <input
              type="number"
              className="ml-input"
              step="0.05"
              min="0.01"
              max="1"
              value={learningRate}
              onChange={(e) => setLearningRate(Math.max(0.01, parseFloat(e.target.value) || 0.1))}
            />
          </div>
          <div className="ml-field">
            <label>Max Epochs</label>
            <input
              type="number"
              className="ml-input"
              min="1"
              max="100"
              value={maxEpochs}
              onChange={(e) => setMaxEpochs(Math.max(1, parseInt(e.target.value, 10) || 10))}
            />
          </div>
        </div>

        <div className="ml-controls-2col">
          <div className="ml-field">
            <label>Activation</label>
            <select
              className="ml-select"
              value={activation}
              onChange={(e) => setActivation(e.target.value)}
            >
              <option value="step">Step Function</option>
              <option value="sigmoid">Sigmoid</option>
              <option value="relu">ReLU</option>
              <option value="tanh">Tanh</option>
            </select>
          </div>
          <div className="ml-field">
            <label>
              Speed <strong>{speed}x</strong>
            </label>
            <input
              type="range"
              className="ml-range"
              min="1"
              max="10"
              value={speed}
              onChange={(e) => setSpeed(parseInt(e.target.value, 10))}
            />
          </div>
        </div>

        <div className="ml-sub-heading">Dataset Presets</div>
        <div className="ml-pill-group">
          {[
            { k: 'and', label: 'AND Gate' },
            { k: 'or', label: 'OR Gate' },
            { k: 'nand', label: 'NAND Gate' },
            { k: 'custom', label: 'Custom Linear' }
          ].map((p) => (
            <button
              key={p.k}
              type="button"
              className={`ml-pill ${presetKey === p.k ? 'active' : ''}`}
              onClick={() => handlePreset(p.k)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="ml-sub-heading" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>Editable Training Data</span>
          <button type="button" className="ml-btn ml-btn-sm" onClick={handleAddRow}>
            <Plus size={12} /> Add Row
          </button>
        </div>

        <table className="ml-dataset-table">
          <thead>
            <tr>
              <th>x₁</th>
              <th>x₂</th>
              <th>Target</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {dataset.map((row, idx) => (
              <tr
                key={idx}
                className={lastSampleState && lastSampleState.sampleIndex === idx ? 'is-active' : ''}
              >
                <td>
                  <input
                    type="number"
                    step="0.1"
                    className="ml-cell-num-input"
                    value={row.x1}
                    onChange={(e) => handleCellChange(idx, 'x1', e.target.value)}
                  />
                </td>
                <td>
                  <input
                    type="number"
                    step="0.1"
                    className="ml-cell-num-input"
                    value={row.x2}
                    onChange={(e) => handleCellChange(idx, 'x2', e.target.value)}
                  />
                </td>
                <td>
                  <button
                    type="button"
                    className={`ml-pill ${row.target === 1 ? 'active' : ''}`}
                    onClick={() =>
                      handleCellChange(idx, 'target', row.target === 1 ? 0 : 1)
                    }
                  >
                    {row.target}
                  </button>
                </td>
                <td>
                  <button
                    type="button"
                    className="ml-btn ml-btn-sm"
                    onClick={() => handleDeleteRow(idx)}
                    disabled={dataset.length <= 2}
                    title="Delete row"
                  >
                    <Trash2 size={12} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="ml-btn-row">
          <button
            type="button"
            className="ml-btn ml-btn-primary"
            onClick={() => setIsPlaying((p) => !p)}
          >
            {isPlaying ? <Pause size={14} /> : <Play size={14} />}
            {isPlaying ? 'Pause' : 'Train Auto'}
          </button>
          <button type="button" className="ml-btn" onClick={stepOneSample}>
            <StepForward size={14} /> Step
          </button>
          <button type="button" className="ml-btn" onClick={runOneEpoch}>
            <FastForward size={14} /> +1 Epoch
          </button>
          <button type="button" className="ml-btn" onClick={resetModel}>
            <RotateCcw size={14} /> Reset
          </button>
        </div>
      </div>

      {/* Right Visualization Panel */}
      <div className="ml-lab-panel">
        <div className="ml-stats-strip">
          <span className="ml-stat-chip">
            Epoch: <strong>{epoch}/{maxEpochs}</strong>
          </span>
          <span className="ml-stat-chip">
            w₁: <strong>{weights[0].toFixed(3)}</strong>
          </span>
          <span className="ml-stat-chip">
            w₂: <strong>{weights[1].toFixed(3)}</strong>
          </span>
          <span className="ml-stat-chip">
            Bias (b): <strong>{bias.toFixed(3)}</strong>
          </span>
        </div>

        <div className="ml-status-banner">
          {lastSampleState ? (
            <span>
              <strong>Sample [{lastSampleState.x1}, {lastSampleState.x2}]</strong> (Target:{' '}
              {lastSampleState.target}) &rarr;{' '}
              <span className="ml-mono">
                z = {lastSampleState.z.toFixed(3)}, y = {lastSampleState.y.toFixed(3)}, error ={' '}
                {lastSampleState.error.toFixed(3)}
              </span>{' '}
              {lastSampleState.updated ? '— Weights updated!' : '— Correctly classified.'}
            </span>
          ) : (
            <span>
              Ready to train on <strong>{dataset.length} samples</strong> using{' '}
              <strong>{activation}</strong> activation.
            </span>
          )}
        </div>

        {/* SVG Single-Layer Perceptron Diagram */}
        <div className="ml-svg-stage">
          <svg viewBox="0 0 560 220" role="img" aria-label="Single Layer Perceptron diagram">
            <defs>
              <marker
                id="perc-arrow"
                markerWidth="8"
                markerHeight="6"
                refX="7"
                refY="3"
                orient="auto"
              >
                <polygon points="0 0, 8 3, 0 6" fill="#64748b" />
              </marker>
            </defs>

            {/* Connections */}
            <line
              x1="92"
              y1="52"
              x2="232"
              y2="110"
              stroke={edgeStroke(weights[0])}
              strokeWidth={edgeWidth(weights[0])}
              strokeOpacity="0.75"
              markerEnd="url(#perc-arrow)"
            />
            <line
              x1="92"
              y1="120"
              x2="232"
              y2="110"
              stroke={edgeStroke(weights[1])}
              strokeWidth={edgeWidth(weights[1])}
              strokeOpacity="0.75"
              markerEnd="url(#perc-arrow)"
            />
            <line
              x1="92"
              y1="184"
              x2="232"
              y2="116"
              stroke="#f59e0b"
              strokeWidth={edgeWidth(bias)}
              strokeOpacity="0.8"
              strokeDasharray="4 3"
              markerEnd="url(#perc-arrow)"
            />
            <line
              x1="288"
              y1="110"
              x2="352"
              y2="110"
              stroke="#64748b"
              strokeWidth="2.5"
              markerEnd="url(#perc-arrow)"
            />
            <line
              x1="408"
              y1="110"
              x2="472"
              y2="110"
              stroke="#64748b"
              strokeWidth="2.5"
              markerEnd="url(#perc-arrow)"
            />

            {/* Weight Pill Badges */}
            <g transform="translate(152, 68)">
              <rect x="-32" y="-11" width="64" height="20" rx="5" fill="#1e293b" />
              <text x="0" y="3" textAnchor="middle" fill="#fff" fontSize="10" fontWeight="700">
                w₁={weights[0].toFixed(2)}
              </text>
            </g>
            <g transform="translate(152, 118)">
              <rect x="-32" y="-11" width="64" height="20" rx="5" fill="#1e293b" />
              <text x="0" y="3" textAnchor="middle" fill="#fff" fontSize="10" fontWeight="700">
                w₂={weights[1].toFixed(2)}
              </text>
            </g>
            <g transform="translate(158, 168)">
              <rect x="-29" y="-11" width="58" height="20" rx="5" fill="#d97706" />
              <text x="0" y="3" textAnchor="middle" fill="#fff" fontSize="10" fontWeight="700">
                b={bias.toFixed(2)}
              </text>
            </g>

            {/* Input Nodes */}
            <circle cx="65" cy="52" r="24" fill="#10b981" stroke="#fff" strokeWidth="2" />
            <text x="65" y="56" textAnchor="middle" fill="#fff" fontSize="13" fontWeight="700">
              {lastSampleState ? `x₁=${lastSampleState.x1}` : 'x₁'}
            </text>

            <circle cx="65" cy="120" r="24" fill="#10b981" stroke="#fff" strokeWidth="2" />
            <text x="65" y="124" textAnchor="middle" fill="#fff" fontSize="13" fontWeight="700">
              {lastSampleState ? `x₂=${lastSampleState.x2}` : 'x₂'}
            </text>

            <circle cx="65" cy="184" r="20" fill="#f59e0b" stroke="#fff" strokeWidth="2" />
            <text x="65" y="188" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="700">
              Bias 1
            </text>

            {/* Sum Node */}
            <circle cx="262" cy="110" r="27" fill="#8b59b6" stroke="#fff" strokeWidth="2" />
            <text x="262" y="108" textAnchor="middle" fill="#fff" fontSize="14" fontWeight="700">
              Σ
            </text>
            <text x="262" y="123" textAnchor="middle" fill="#f3e8ff" fontSize="10" fontWeight="600">
              {lastSampleState ? lastSampleState.z.toFixed(2) : 'z'}
            </text>

            {/* Activation Node */}
            <circle cx="382" cy="110" r="27" fill="#2563eb" stroke="#fff" strokeWidth="2" />
            <text x="382" y="108" textAnchor="middle" fill="#fff" fontSize="13" fontWeight="700">
              f(z)
            </text>
            <text x="382" y="123" textAnchor="middle" fill="#dbeafe" fontSize="10" fontWeight="600">
              {activation}
            </text>

            {/* Output Node */}
            <circle cx="502" cy="110" r="26" fill="#ef4444" stroke="#fff" strokeWidth="2" />
            <text x="502" y="108" textAnchor="middle" fill="#fff" fontSize="13" fontWeight="700">
              y
            </text>
            <text x="502" y="123" textAnchor="middle" fill="#fee2e2" fontSize="10" fontWeight="700">
              {lastSampleState ? lastSampleState.y.toFixed(2) : 'out'}
            </text>
          </svg>
        </div>

        {/* Sub-view Switcher */}
        <div className="ml-view-tabs">
          <button
            type="button"
            className={`ml-pill ${activeView === 'boundary' ? 'active' : ''}`}
            onClick={() => setActiveView('boundary')}
          >
            Decision Boundary & Activation
          </button>
          <button
            type="button"
            className={`ml-pill ${activeView === 'steps' ? 'active' : ''}`}
            onClick={() => setActiveView('steps')}
          >
            Learning Steps ({stepsLog.length})
          </button>
        </div>

        {activeView === 'boundary' ? (
          <div className="ml-split-viz">
            <div className="ml-canvas-box">
              <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--color-text-main)' }}>
                2D Linear Decision Boundary ([-0.5, 1.5]²)
              </div>
              <canvas ref={canvasRef} width={280} height={240} />
              <div style={{ fontSize: '0.74rem', color: 'var(--color-text-muted)' }}>
                Green region = Class 1 | Red region = Class 0 | Blue line = w₁x₁ + w₂x₂ + b = 0
              </div>
            </div>

            <div>
              <ActivationPlot
                type={activation}
                currentZ={lastSampleState ? lastSampleState.z : null}
                height={180}
              />
            </div>
          </div>
        ) : (
          <div className="ml-steps-log">
            {stepsLog
              .slice()
              .reverse()
              .map((item) => (
                <div
                  key={item.id}
                  className={`ml-step-item ${item.type === 'update' ? 'is-update' : ''}`}
                >
                  <div style={{ fontWeight: 700 }}>{item.title}</div>
                  <div className="ml-mono" style={{ color: 'var(--color-text-muted)' }}>
                    {item.details}
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}
