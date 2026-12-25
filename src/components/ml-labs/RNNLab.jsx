import React, { useState, useEffect, useMemo } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Plus,
  Trash2,
  Zap,
  ArrowLeftRight,
  GitBranch,
  RefreshCw
} from 'lucide-react';
import {
  RNN_PRESETS,
  runRNNForwardAndBPTT,
  applyRNNBPTTUpdate
} from './shared/rnnEngine';

function fmt(n, d = 3) {
  const v = Number(n) || 0;
  return (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d);
}

export default function RNNLab() {
  const [presetKey, setPresetKey] = useState('stock');
  const [params, setParams] = useState(RNN_PRESETS.stock.params);
  const [inputs, setInputs] = useState(RNN_PRESETS.stock.inputs);
  const [targets, setTargets] = useState(RNN_PRESETS.stock.targets);
  const [labels, setLabels] = useState(RNN_PRESETS.stock.labels);
  const [hiddenAct, setHiddenAct] = useState(RNN_PRESETS.stock.hiddenAct);
  const [outputAct, setOutputAct] = useState(RNN_PRESETS.stock.outputAct);
  const [readoutMode, setReadoutMode] = useState(RNN_PRESETS.stock.readoutMode);
  const [h0, setH0] = useState(RNN_PRESETS.stock.h0);
  const [learningRate, setLearningRate] = useState(RNN_PRESETS.stock.learningRate);

  const [viewMode, setViewMode] = useState('unrolled'); // 'unrolled' | 'rolled'
  const [showBPTT, setShowBPTT] = useState(true);
  const [selectedStep, setSelectedStep] = useState(RNN_PRESETS.stock.inputs.length);
  const [isPlaying, setIsPlaying] = useState(false);
  const [bottomTab, setBottomTab] = useState('math'); // 'math' | 'gradients'
  const [updateCount, setUpdateCount] = useState(0);

  const result = useMemo(
    () =>
      runRNNForwardAndBPTT({
        inputs,
        targets,
        labels,
        params,
        h0,
        hiddenAct,
        outputAct,
        readoutMode
      }),
    [inputs, targets, labels, params, h0, hiddenAct, outputAct, readoutMode]
  );

  // Playback loop stepping t = 1..T
  useEffect(() => {
    if (!isPlaying) return undefined;
    const id = setInterval(() => {
      setSelectedStep((prev) => {
        if (prev >= inputs.length) {
          setIsPlaying(false);
          return inputs.length;
        }
        return prev + 1;
      });
    }, 950);
    return () => clearInterval(id);
  }, [isPlaying, inputs.length]);

  const loadPreset = (key) => {
    const p = RNN_PRESETS[key];
    setIsPlaying(false);
    setPresetKey(key);
    setParams({ ...p.params });
    setInputs([...p.inputs]);
    setTargets([...p.targets]);
    setLabels([...p.labels]);
    setHiddenAct(p.hiddenAct);
    setOutputAct(p.outputAct);
    setReadoutMode(p.readoutMode);
    setH0(p.h0);
    setLearningRate(p.learningRate);
    setSelectedStep(p.inputs.length);
    setUpdateCount(0);
  };

  const handleParamChange = (key, rawVal) => {
    const num = parseFloat(rawVal);
    setParams((prev) => ({ ...prev, [key]: Number.isNaN(num) ? 0 : num }));
  };

  const handleAddStep = () => {
    if (inputs.length >= 6) return;
    const nextT = inputs.length + 1;
    setInputs((prev) => [...prev, 0.5]);
    setTargets((prev) => [...prev, 1.0]);
    setLabels((prev) => [...prev, `t=${nextT}`]);
    setSelectedStep(nextT);
  };

  const handleRemoveStep = (idx) => {
    if (inputs.length <= 2) return;
    setInputs((prev) => prev.filter((_, i) => i !== idx));
    setTargets((prev) => prev.filter((_, i) => i !== idx));
    setLabels((prev) => prev.filter((_, i) => i !== idx));
    setSelectedStep((prev) => Math.min(prev, inputs.length - 1));
  };

  const handleBPTTUpdate = () => {
    setIsPlaying(false);
    setParams((prev) => applyRNNBPTTUpdate(prev, result.grads, learningRate));
    setUpdateCount((c) => c + 1);
  };

  const safeStepIdx = Math.max(0, Math.min(result.steps.length - 1, selectedStep - 1));
  const activeStepObj = result.steps[safeStepIdx];

  // Unrolled SVG layout calculation
  const T = result.steps.length;
  const colGap = T <= 3 ? 215 : T === 4 ? 175 : 148;
  const unrollW = Math.max(660, 120 + (T - 1) * colGap + 120);
  const unrollH = 335;

  const regimeColor =
    result.regime === 'Vanishing'
      ? '#f59e0b'
      : result.regime === 'Exploding'
      ? '#ef4444'
      : '#10b981';

  return (
    <div className="ml-lab-grid">
      {/* Left Configuration Panel */}
      <div className="ml-lab-panel">
        <h3 className="ml-panel-title">
          <span>Vanilla RNN Controls</span>
          <span
            className="ml-regime-pill"
            style={{
              backgroundColor: `${regimeColor}1f`,
              color: regimeColor,
              borderColor: `${regimeColor}55`
            }}
          >
            {result.regime}
          </span>
        </h3>

        <div className="ml-sub-heading" style={{ marginTop: 0 }}>
          Lecture Presets
        </div>
        <div className="ml-pill-group">
          {Object.values(RNN_PRESETS).map((p) => (
            <button
              key={p.id}
              type="button"
              className={`ml-pill ${presetKey === p.id ? 'active' : ''}`}
              onClick={() => loadPreset(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="ml-sub-heading">Shared Parameters (CSE 3203 / UofT)</div>
        {[
          { k: 'w1', label: 'w₁ / u (Input → Hidden)', min: -2.5, max: 2.5, step: 0.05 },
          { k: 'w2', label: 'w₂ / w (Recurrent Feedback)', min: -2.5, max: 2.5, step: 0.05 },
          { k: 'b1', label: 'b₁ (Hidden Bias)', min: -2, max: 2, step: 0.05 },
          { k: 'w3', label: 'w₃ / v (Hidden → Output)', min: -2.5, max: 2.5, step: 0.05 },
          { k: 'b2', label: 'b₂ (Output Bias)', min: -2, max: 2, step: 0.05 }
        ].map((item) => (
          <div key={item.k} className="ml-slider-num-row">
            <div className="ml-field" style={{ marginBottom: 0 }}>
              <label>
                {item.label} <strong>{fmt(params[item.k], 2)}</strong>
              </label>
              <input
                type="range"
                className="ml-range"
                min={item.min}
                max={item.max}
                step={item.step}
                value={params[item.k]}
                onChange={(e) => handleParamChange(item.k, e.target.value)}
              />
            </div>
            <input
              type="number"
              step={item.step}
              className="ml-input ml-compact-num"
              value={params[item.k]}
              onChange={(e) => handleParamChange(item.k, e.target.value)}
            />
          </div>
        ))}

        <div className="ml-controls-2col" style={{ marginTop: 8 }}>
          <div className="ml-field">
            <label>Hidden Act. φ(z)</label>
            <select
              className="ml-select"
              value={hiddenAct}
              onChange={(e) => setHiddenAct(e.target.value)}
            >
              <option value="relu">ReLU</option>
              <option value="linear">Linear</option>
              <option value="tanh">Tanh</option>
              <option value="sigmoid">Sigmoid</option>
            </select>
          </div>
          <div className="ml-field">
            <label>Output Act.</label>
            <select
              className="ml-select"
              value={outputAct}
              onChange={(e) => setOutputAct(e.target.value)}
            >
              <option value="linear">Linear</option>
              <option value="sigmoid">Sigmoid</option>
            </select>
          </div>
          <div className="ml-field">
            <label>Initial h₀ / y₀</label>
            <input
              type="number"
              step="0.1"
              className="ml-input"
              value={h0}
              onChange={(e) => setH0(parseFloat(e.target.value) || 0)}
            />
          </div>
          <div className="ml-field">
            <label>LR (α)</label>
            <input
              type="number"
              step="0.005"
              min="0.001"
              max="0.5"
              className="ml-input"
              value={learningRate}
              onChange={(e) => setLearningRate(Math.max(0.001, parseFloat(e.target.value) || 0.05))}
            />
          </div>
        </div>

        <div className="ml-field">
          <label>Readout / Loss Mode</label>
          <div className="ml-pill-group">
            <button
              type="button"
              className={`ml-pill ${readoutMode === 'final' ? 'active' : ''}`}
              onClick={() => setReadoutMode('final')}
            >
              Final Step Only (Fig. 2)
            </button>
            <button
              type="button"
              className={`ml-pill ${readoutMode === 'all' ? 'active' : ''}`}
              onClick={() => setReadoutMode('all')}
            >
              Every Step (UofT)
            </button>
          </div>
        </div>

        <div
          className="ml-sub-heading"
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <span>Sequence Inputs ({T} steps)</span>
          <button
            type="button"
            className="ml-btn ml-btn-sm"
            onClick={handleAddStep}
            disabled={inputs.length >= 6}
          >
            <Plus size={12} /> Add Step
          </button>
        </div>

        <table className="ml-dataset-table">
          <thead>
            <tr>
              <th>Step</th>
              <th>Input xₜ</th>
              <th>Target</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {inputs.map((val, idx) => (
              <tr
                key={idx}
                className={selectedStep === idx + 1 ? 'is-active' : ''}
                onClick={() => setSelectedStep(idx + 1)}
                style={{ cursor: 'pointer' }}
              >
                <td style={{ fontWeight: 600 }}>{labels[idx] || `t=${idx + 1}`}</td>
                <td>
                  <input
                    type="number"
                    step="0.1"
                    className="ml-cell-num-input"
                    value={val}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => {
                      const n = parseFloat(e.target.value);
                      setInputs((prev) =>
                        prev.map((v, i) => (i === idx ? (Number.isNaN(n) ? 0 : n) : v))
                      );
                    }}
                  />
                </td>
                <td>
                  <input
                    type="number"
                    step="0.1"
                    className="ml-cell-num-input"
                    value={targets[idx]}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => {
                      const n = parseFloat(e.target.value);
                      setTargets((prev) =>
                        prev.map((v, i) => (i === idx ? (Number.isNaN(n) ? 0 : n) : v))
                      );
                    }}
                  />
                </td>
                <td>
                  <button
                    type="button"
                    className="ml-btn ml-btn-sm"
                    disabled={inputs.length <= 2}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveStep(idx);
                    }}
                    title="Remove step"
                  >
                    <Trash2 size={11} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="ml-btn-row">
          <button type="button" className="ml-btn ml-btn-primary" onClick={handleBPTTUpdate}>
            <Zap size={14} /> Step BPTT Update
          </button>
          <button
            type="button"
            className="ml-btn"
            onClick={() => {
              if (selectedStep >= inputs.length) setSelectedStep(1);
              setIsPlaying((p) => !p);
            }}
          >
            {isPlaying ? <Pause size={14} /> : <Play size={14} />}
            {isPlaying ? 'Pause' : 'Play t=1..T'}
          </button>
          <button type="button" className="ml-btn" onClick={() => loadPreset(presetKey)}>
            <RotateCcw size={14} /> Reset
          </button>
        </div>
      </div>

      {/* Right Visualization & Derivation Panel */}
      <div className="ml-lab-panel">
        <div className="ml-stats-strip">
          <span className="ml-stat-chip">
            Total Loss ℒ: <strong>{fmt(result.totalLoss, 4)}</strong>
          </span>
          <span className="ml-stat-chip">
            Final ŷₜ: <strong>{fmt(result.steps[T - 1]?.yHat, 3)}</strong>
          </span>
          <span className="ml-stat-chip">
            BPTT Updates: <strong>{updateCount}</strong>
          </span>
          <span className="ml-stat-chip">
            (w₂)<sup>{T - 1}</sup>:{' '}
            <strong style={{ color: regimeColor }}>
              {fmt(Math.abs(params.w2) ** (T - 1), 3)}×
            </strong>
          </span>
        </div>

        <div className="ml-context-banner">{RNN_PRESETS[presetKey]?.description}</div>

        {/* Diagram Mode Bar */}
        <div className="ml-flow-toolbar">
          <div className="ml-pill-group">
            <button
              type="button"
              className={`ml-pill ${viewMode === 'unrolled' ? 'active' : ''}`}
              onClick={() => setViewMode('unrolled')}
            >
              <GitBranch size={11} style={{ marginRight: 4, verticalAlign: '-1px' }} />
              Unrolled Through Time (Fig. 2 / Fig. 5)
            </button>
            <button
              type="button"
              className={`ml-pill ${viewMode === 'rolled' ? 'active' : ''}`}
              onClick={() => setViewMode('rolled')}
            >
              <RefreshCw size={11} style={{ marginRight: 4, verticalAlign: '-1px' }} />
              Rolled Feedback Loop (Fig. 1)
            </button>
          </div>

          {viewMode === 'unrolled' ? (
            <button
              type="button"
              className={`ml-pill ${showBPTT ? 'active' : ''}`}
              onClick={() => setShowBPTT((b) => !b)}
            >
              <ArrowLeftRight size={11} style={{ marginRight: 4, verticalAlign: '-1px' }} />
              BPTT Gradient Flow: {showBPTT ? 'ON' : 'OFF'}
            </button>
          ) : (
            <div className="ml-pill-group">
              {result.steps.map((s) => (
                <button
                  key={s.t}
                  type="button"
                  className={`ml-pill ${selectedStep === s.t ? 'active' : ''}`}
                  onClick={() => setSelectedStep(s.t)}
                >
                  t={s.t}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Interactive SVG Stage */}
        <div className="ml-svg-stage">
          {viewMode === 'unrolled' ? (
            <svg viewBox={`0 0 ${unrollW} ${unrollH}`} role="img" aria-label="Unrolled Vanilla RNN">
              <defs>
                <marker id="rnn-fwd" markerWidth="7" markerHeight="6" refX="6" refY="3" orient="auto">
                  <polygon points="0 0, 7 3, 0 6" fill="#3b82f6" />
                </marker>
                <marker id="rnn-bwd" markerWidth="7" markerHeight="6" refX="6" refY="3" orient="auto">
                  <polygon points="0 0, 7 3, 0 6" fill="#f59e0b" />
                </marker>
              </defs>

              {/* Initial hidden state h0 box */}
              <g>
                <rect
                  x="16"
                  y="148"
                  width="54"
                  height="38"
                  rx="7"
                  fill="var(--color-surface-hover)"
                  stroke="var(--color-border)"
                  strokeWidth="1.5"
                />
                <text x="43" y="164" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--color-text-muted)">
                  h₀ / y₀
                </text>
                <text x="43" y="179" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--color-text-main)">
                  {fmt(h0, 2)}
                </text>
                <line
                  x1="70"
                  y1="167"
                  x2={120 - 44}
                  y2="167"
                  stroke="#3b82f6"
                  strokeWidth="2"
                  markerEnd="url(#rnn-fwd)"
                />
              </g>

              {result.steps.map((s, idx) => {
                const cx = 120 + idx * colGap;
                const isSel = selectedStep === s.t;
                const nextCx = idx < T - 1 ? 120 + (idx + 1) * colGap : null;
                const outOpacity = s.activeReadout ? 1 : 0.34;

                return (
                  <g
                    key={s.t}
                    style={{ cursor: 'pointer' }}
                    onClick={() => setSelectedStep(s.t)}
                  >
                    {/* Column highlight backdrop */}
                    {isSel && (
                      <rect
                        x={cx - 56}
                        y="12"
                        width="112"
                        height={unrollH - 22}
                        rx="12"
                        fill="var(--color-primary-light)"
                        fillOpacity="0.45"
                        stroke="var(--color-primary)"
                        strokeWidth="1.4"
                        strokeDasharray="4 3"
                      />
                    )}

                    {/* Time label */}
                    <text
                      x={cx}
                      y="30"
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fill={isSel ? 'var(--color-primary)' : 'var(--color-text-muted)'}
                    >
                      {s.label} (t={s.t})
                    </text>

                    {/* Readout box yHat_t */}
                    <g opacity={outOpacity}>
                      <line
                        x1={cx}
                        y1="133"
                        x2={cx}
                        y2="92"
                        stroke="#10b981"
                        strokeWidth="2.1"
                        markerEnd="url(#rnn-fwd)"
                      />
                      <rect
                        x={cx + 6}
                        y="101"
                        width="44"
                        height="16"
                        rx="4"
                        fill="var(--color-surface)"
                        stroke="#cbd5e1"
                      />
                      <text x={cx + 28} y="112" textAnchor="middle" fontSize="9" fontWeight="700" fill="#059669">
                        w₃={fmt(params.w3, 1)}
                      </text>

                      <rect
                        x={cx - 40}
                        y="44"
                        width="80"
                        height="44"
                        rx="8"
                        fill="#ecfdf5"
                        stroke="#10b981"
                        strokeWidth="2"
                      />
                      <text x={cx} y="60" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#047857">
                        ŷ{s.t} = {fmt(s.yHat, 3)}
                      </text>
                      <text x={cx} y="75" textAnchor="middle" fontSize="9" fill="#065f46">
                        {s.activeReadout ? `Target: ${fmt(s.target, 2)}` : '(Ignored)'}
                      </text>
                    </g>

                    {/* Hidden state node h_t */}
                    <rect
                      x={cx - 42}
                      y="135"
                      width="84"
                      height="64"
                      rx="10"
                      fill="#7c3aed"
                      stroke={isSel ? '#f59e0b' : '#ffffff'}
                      strokeWidth={isSel ? 3 : 2}
                    />
                    <text x={cx} y="153" textAnchor="middle" fontSize="10" fontWeight="700" fill="#ede9fe">
                      h{s.t} ({hiddenAct})
                    </text>
                    <text x={cx} y="172" textAnchor="middle" fontSize="13.5" fontWeight="800" fill="#ffffff">
                      {fmt(s.h, 3)}
                    </text>
                    <text x={cx} y="188" textAnchor="middle" fontSize="9" fill="#ddd6fe">
                      z={fmt(s.z, 2)} | b₁={fmt(params.b1, 1)}
                    </text>

                    {/* BPTT gradient badge below hidden node */}
                    {showBPTT && (
                      <g transform={`translate(${cx}, 214)`}>
                        <rect
                          x="-44"
                          y="-9"
                          width="88"
                          height="19"
                          rx="5"
                          fill="#fef3c7"
                          stroke="#f59e0b"
                          strokeWidth="1.2"
                        />
                        <text x="0" y="3.5" textAnchor="middle" fontSize="8.8" fontWeight="700" fill="#92400e">
                          z̄={fmt(s.zBar, 3)}
                        </text>
                      </g>
                    )}

                    {/* Input arrow x_t -> h_t */}
                    <line
                      x1={cx}
                      y1="264"
                      x2={cx}
                      y2="203"
                      stroke="#2563eb"
                      strokeWidth="2.1"
                      markerEnd="url(#rnn-fwd)"
                    />
                    <rect
                      x={cx + 6}
                      y="234"
                      width="44"
                      height="16"
                      rx="4"
                      fill="var(--color-surface)"
                      stroke="#cbd5e1"
                    />
                    <text x={cx + 28} y="245" textAnchor="middle" fontSize="9" fontWeight="700" fill="#2563eb">
                      w₁={fmt(params.w1, 1)}
                    </text>

                    {/* Input node x_t */}
                    <rect
                      x={cx - 38}
                      y="266"
                      width="76"
                      height="38"
                      rx="8"
                      fill="#eff6ff"
                      stroke="#2563eb"
                      strokeWidth="2"
                    />
                    <text x={cx} y="282" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#1d4ed8">
                      Input x{s.t}
                    </text>
                    <text x={cx} y="297" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#1e3a8a">
                      {fmt(s.x, 2)}
                    </text>

                    {/* Recurrent connection w2 to next step + BPTT backward pulse */}
                    {nextCx !== null && (
                      <g>
                        <line
                          x1={cx + 42}
                          y1="158"
                          x2={nextCx - 45}
                          y2="158"
                          stroke="#7c3aed"
                          strokeWidth="2.3"
                          markerEnd="url(#rnn-fwd)"
                        />
                        <rect
                          x={(cx + nextCx) / 2 - 28}
                          y="136"
                          width="56"
                          height="16"
                          rx="4"
                          fill="#ede9fe"
                          stroke="#7c3aed"
                          strokeWidth="0.9"
                        />
                        <text
                          x={(cx + nextCx) / 2}
                          y="147"
                          textAnchor="middle"
                          fontSize="9"
                          fontWeight="700"
                          fill="#5b21b6"
                        >
                          w₂={fmt(params.w2, 2)}
                        </text>

                        {showBPTT && (
                          <path
                            d={`M ${nextCx - 44} 180 L ${cx + 45} 180`}
                            className="ml-grad-flow-pulse"
                            stroke="#f59e0b"
                            strokeWidth="2.4"
                            fill="none"
                            markerEnd="url(#rnn-bwd)"
                          />
                        )}
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>
          ) : (
            /* Rolled Single-Unit Feedback Loop (Matches Akram Fig. 1) */
            <svg viewBox="0 0 680 260" role="img" aria-label="Rolled Vanilla RNN Feedback Cell">
              <defs>
                <marker id="rol-fwd" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
                  <polygon points="0 0, 8 3, 0 6" fill="#2563eb" />
                </marker>
                <marker id="rol-loop" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
                  <polygon points="0 0, 8 3, 0 6" fill="#7c3aed" />
                </marker>
              </defs>

              <text x="340" y="24" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--color-text-muted)">
                Compact Rolled Cell — Active Step: {activeStepObj?.label} (t={activeStepObj?.t})
              </text>

              {/* Input box */}
              <rect x="34" y="88" width="90" height="58" rx="9" fill="#eff6ff" stroke="#2563eb" strokeWidth="2.2" />
              <text x="79" y="110" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#1d4ed8">
                Input xₜ
              </text>
              <text x="79" y="132" textAnchor="middle" fontSize="15" fontWeight="800" fill="#1e3a8a">
                {fmt(activeStepObj?.x, 2)}
              </text>

              {/* w1 arrow */}
              <line x1="124" y1="117" x2="196" y2="117" stroke="#2563eb" strokeWidth="2.4" markerEnd="url(#rol-fwd)" />
              <rect x="134" y="91" width="52" height="19" rx="5" fill="#1e293b" />
              <text x="160" y="104" textAnchor="middle" fontSize="10" fontWeight="700" fill="#fff">
                w₁={fmt(params.w1, 2)}
              </text>

              {/* Sum node */}
              <circle cx="224" cy="117" r="24" fill="#f8fafc" stroke="#2563eb" strokeWidth="2.4" />
              <text x="224" y="115" textAnchor="middle" fontSize="14" fontWeight="800" fill="#0f172a">
                sum
              </text>
              <text x="224" y="129" textAnchor="middle" fontSize="8.5" fontWeight="600" fill="#475569">
                +b₁({fmt(params.b1, 1)})
              </text>

              {/* sum -> activation */}
              <line x1="248" y1="117" x2="314" y2="117" stroke="#2563eb" strokeWidth="2.4" markerEnd="url(#rol-fwd)" />
              <text x="281" y="108" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="var(--color-text-muted)">
                z={fmt(activeStepObj?.z, 2)}
              </text>

              {/* Activation / Hidden state box */}
              <rect x="318" y="80" width="112" height="74" rx="10" fill="#7c3aed" stroke="#fff" strokeWidth="2" />
              <text x="374" y="104" textAnchor="middle" fontSize="11" fontWeight="700" fill="#ede9fe">
                yₜ = {hiddenAct}(z)
              </text>
              <text x="374" y="132" textAnchor="middle" fontSize="17" fontWeight="800" fill="#ffffff">
                {fmt(activeStepObj?.h, 3)}
              </text>

              {/* w3 arrow */}
              <line x1="430" y1="117" x2="520" y2="117" stroke="#10b981" strokeWidth="2.4" markerEnd="url(#rol-fwd)" />
              <rect x="441" y="88" width="68" height="22" rx="5" fill="#059669" />
              <text x="475" y="103" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#fff">
                w₃={fmt(params.w3, 1)} | b₂={fmt(params.b2, 1)}
              </text>

              {/* Output box */}
              <rect x="524" y="88" width="116" height="58" rx="9" fill="#ecfdf5" stroke="#10b981" strokeWidth="2.2" />
              <text x="582" y="110" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#047857">
                Predicted ŷₜ
              </text>
              <text x="582" y="132" textAnchor="middle" fontSize="15" fontWeight="800" fill="#065f46">
                {fmt(activeStepObj?.yHat, 3)}
              </text>

              {/* Recurrent feedback loop */}
              <path
                d="M 374 154 C 374 232, 224 232, 224 146"
                fill="none"
                stroke="#7c3aed"
                strokeWidth="3"
                className="ml-grad-flow-pulse"
                markerEnd="url(#rol-loop)"
              />
              <rect x="247" y="196" width="106" height="24" rx="6" fill="#ede9fe" stroke="#7c3aed" strokeWidth="1.4" />
              <text x="300" y="212" textAnchor="middle" fontSize="10" fontWeight="700" fill="#5b21b6">
                w₂={fmt(params.w2, 2)} · hₜ₋₁={fmt(activeStepObj?.hPrev, 2)}
              </text>
            </svg>
          )}
        </div>

        {/* Bottom Tabs */}
        <div className="ml-view-tabs">
          <button
            type="button"
            className={`ml-pill ${bottomTab === 'math' ? 'active' : ''}`}
            onClick={() => setBottomTab('math')}
          >
            Step-by-Step Forward &amp; BPTT Math
          </button>
          <button
            type="button"
            className={`ml-pill ${bottomTab === 'gradients' ? 'active' : ''}`}
            onClick={() => setBottomTab('gradients')}
          >
            Vanishing vs. Exploding Gradients (w₂)<sup>k</sup>
          </button>
        </div>

        {bottomTab === 'math' ? (
          <div>
            {/* Per-time-step color-coded equation cards */}
            <div className="ml-eq-grid">
              {result.steps.map((s) => (
                <div
                  key={s.t}
                  className={`ml-eq-card ${selectedStep === s.t ? 'is-highlight' : ''}`}
                  style={{ '--eq-accent': selectedStep === s.t ? '#2563eb' : '#7c3aed' }}
                  onClick={() => setSelectedStep(s.t)}
                >
                  <div className="ml-eq-header">
                    <span className="ml-eq-step-num">
                      {s.label} (t = {s.t})
                    </span>
                    <span className="ml-var-chip is-cell">
                      h{s.t} = {fmt(s.h, 3)}
                    </span>
                  </div>
                  <div className="ml-eq-symbolic">
                    zₜ = w₁xₜ + w₂hₜ₋₁ + b₁ &rarr; hₜ = {hiddenAct}(zₜ)
                  </div>
                  <div className="ml-eq-subst">{s.zExpr}</div>
                  <div className="ml-eq-result-row">
                    <span>
                      ŷ{s.t} = <strong>{fmt(s.yHat, 3)}</strong>
                      {s.activeReadout ? ` (target ${fmt(s.target, 2)})` : ' (ignored)'}
                    </span>
                    <span className="ml-var-chip is-grad">
                      z̄{s.t} = {fmt(s.zBar, 3)}
                    </span>
                  </div>
                  <div className="ml-eq-note">
                    BPTT: h̄{s.t} = {s.hBarExpr}
                  </div>
                </div>
              ))}
            </div>

            {/* Shared-weight BPTT summation table (Grosse Eq. 12–14) */}
            <div className="ml-bp-layer-card" style={{ marginTop: 12 }}>
              <div className="ml-bp-layer-header">
                <span className="ml-bp-layer-title">
                  Shared-Weight BPTT Gradient Summations (UofT Eq. 12–14)
                </span>
                <span className="ml-bp-step-badge">Weight Sharing Across {T} Steps</span>
              </div>
              <div className="ml-bp-table-scroll">
                <table className="ml-bp-table">
                  <thead>
                    <tr>
                      <th>Parameter</th>
                      <th>Summation Formula</th>
                      <th>Expanded Per-Step Terms</th>
                      <th>Total Grad</th>
                      <th>New Value (θ − α·grad)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <strong>w₁ (u)</strong>
                      </td>
                      <td className="ml-mono">Σ(t=1..{T}) z̄ₜ·xₜ</td>
                      <td className="ml-mono">
                        {result.terms.w1.map((t) => t.value.toFixed(3)).join(' + ')}
                      </td>
                      <td className="ml-mono">
                        <strong>{fmt(result.grads.w1, 4)}</strong>
                      </td>
                      <td className="ml-mono">
                        {fmt(params.w1 - learningRate * result.grads.w1, 4)}
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <strong>w₂ (w)</strong>
                      </td>
                      <td className="ml-mono">
                        Σ(t=1..<strong>{T - 1}</strong>) z̄ₜ₊₁·hₜ
                      </td>
                      <td className="ml-mono">
                        {result.terms.w2.map((t) => t.value.toFixed(3)).join(' + ')}
                      </td>
                      <td className="ml-mono">
                        <strong>{fmt(result.grads.w2, 4)}</strong>
                      </td>
                      <td className="ml-mono">
                        {fmt(params.w2 - learningRate * result.grads.w2, 4)}
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <strong>b₁</strong>
                      </td>
                      <td className="ml-mono">Σ(t=1..{T}) z̄ₜ</td>
                      <td className="ml-mono">
                        {result.terms.b1.map((t) => t.value.toFixed(3)).join(' + ')}
                      </td>
                      <td className="ml-mono">
                        <strong>{fmt(result.grads.b1, 4)}</strong>
                      </td>
                      <td className="ml-mono">
                        {fmt(params.b1 - learningRate * result.grads.b1, 4)}
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <strong>w₃ (v)</strong>
                      </td>
                      <td className="ml-mono">Σ(t=1..{T}) r̄ₜ·hₜ</td>
                      <td className="ml-mono">
                        {result.terms.w3.map((t) => t.value.toFixed(3)).join(' + ')}
                      </td>
                      <td className="ml-mono">
                        <strong>{fmt(result.grads.w3, 4)}</strong>
                      </td>
                      <td className="ml-mono">
                        {fmt(params.w3 - learningRate * result.grads.w3, 4)}
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <strong>b₂</strong>
                      </td>
                      <td className="ml-mono">Σ(t=1..{T}) r̄ₜ</td>
                      <td className="ml-mono">
                        {result.terms.b2.map((t) => t.value.toFixed(3)).join(' + ')}
                      </td>
                      <td className="ml-mono">
                        <strong>{fmt(result.grads.b2, 4)}</strong>
                      </td>
                      <td className="ml-mono">
                        {fmt(params.b2 - learningRate * result.grads.b2, 4)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="ml-eq-note" style={{ marginTop: 6 }}>
                <strong>Why does w₂ sum to T−1 (when h₀ = 0)?</strong> There are only{' '}
                <strong>{T - 1}</strong> recurrent transitions between {T} hidden states (h₁→h₂,
                h₂→h₃, ...), whereas w₁, b₁, w₃, and b₂ act at all {T} time steps.
                {Math.abs(h0) > 1e-12 &&
                  ` (With non-zero h₀ = ${fmt(h0, 2)}, the z̄₁·h₀ term is also included for exact gradients.)`}
              </p>
            </div>
          </div>
        ) : (
          <div className="ml-bp-layer-card">
            <div className="ml-bp-layer-header">
              <span className="ml-bp-layer-title">
                Gradient Scaling Factor Across Time: |w₂|<sup>k</sup> = |{fmt(params.w2, 2)}|
                <sup>k</sup>
              </span>
              <span
                className="ml-regime-pill"
                style={{
                  backgroundColor: `${regimeColor}1f`,
                  color: regimeColor,
                  borderColor: `${regimeColor}55`
                }}
              >
                {result.regime} Gradient
              </span>
            </div>
            <p style={{ fontSize: '0.84rem', color: 'var(--color-text-muted)', marginBottom: 10 }}>
              {result.regimeDesc} Drag the <strong>w₂</strong> slider on the left to watch this
              curve shift between vanishing, stable, and exploding regimes.
            </p>
            <div className="ml-svg-stage">
              <svg viewBox="0 0 600 190" role="img" aria-label="RNN Gradient Scaling Chart">
                {(() => {
                  const maxVal = Math.max(2, ...result.gradientScaling.map((d) => Math.min(d.factor, 100)));
                  const barW = 36;
                  const gap = 16;
                  const startX = 48;
                  const baseY = 156;
                  const chartH = 126;

                  return (
                    <>
                      <line x1="36" y1="24" x2="36" y2={baseY} stroke="var(--color-border)" strokeWidth="1.5" />
                      <line x1="36" y1={baseY} x2="578" y2={baseY} stroke="var(--color-border)" strokeWidth="1.5" />
                      {/* Reference line at y=1.0 */}
                      {(() => {
                        const yOne = baseY - (1 / maxVal) * chartH;
                        return (
                          <g>
                            <line
                              x1="36"
                              y1={yOne}
                              x2="578"
                              y2={yOne}
                              stroke="#10b981"
                              strokeWidth="1.2"
                              strokeDasharray="4 4"
                            />
                            <text x="32" y={yOne + 3} textAnchor="end" fontSize="9" fill="#059669">
                              1.0
                            </text>
                          </g>
                        );
                      })()}

                      {result.gradientScaling.map((d, i) => {
                        const capped = Math.min(d.factor, maxVal);
                        const bh = Math.max(2, (capped / maxVal) * chartH);
                        const x = startX + i * (barW + gap);
                        const y = baseY - bh;
                        return (
                          <g key={d.stepBack}>
                            <rect
                              x={x}
                              y={y}
                              width={barW}
                              height={bh}
                              rx="4"
                              fill={regimeColor}
                              fillOpacity="0.82"
                            />
                            <text
                              x={x + barW / 2}
                              y={y - 5}
                              textAnchor="middle"
                              fontSize="8.5"
                              fontWeight="700"
                              fill="var(--color-text-main)"
                            >
                              {d.factor > 99 ? '>99' : d.factor < 0.01 && d.factor > 0 ? d.factor.toExponential(0) : d.factor.toFixed(2)}
                            </text>
                            <text
                              x={x + barW / 2}
                              y={baseY + 14}
                              textAnchor="middle"
                              fontSize="9"
                              fill="var(--color-text-muted)"
                            >
                              -{d.stepBack}
                            </text>
                          </g>
                        );
                      })}
                      <text x="307" y="185" textAnchor="middle" fontSize="10" fill="var(--color-text-muted)">
                        Steps Back in Time (k)
                      </text>
                    </>
                  );
                })()}
              </svg>
            </div>
            <div className="ml-context-banner" style={{ marginTop: 10, marginBottom: 0 }}>
              <strong>Motivation for LSTMs:</strong> Switch to the{' '}
              <strong>LSTM Cell Explorer</strong> tab next to see how an additive cell-state highway
              regulated by sigmoid gates resolves this exponential scaling problem.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
