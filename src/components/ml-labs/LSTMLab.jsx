import React, { useState, useEffect, useMemo } from 'react';
import { Play, Pause, RotateCcw, ArrowRight, Plus, Trash2 } from 'lucide-react';
import {
  LSTM_PRESETS,
  computeLSTMCellStep,
  runLSTMSequence
} from './shared/lstmEngine';

function fmt(n, d = 3) {
  const v = Number(n) || 0;
  return (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d);
}

const GATE_META = [
  { key: 'forget', label: 'Forget Gate (fₜ)', act: 'σ(·)', color: '#2563eb' },
  { key: 'input', label: 'Input Gate (iₜ)', act: 'σ(·)', color: '#16a34a' },
  { key: 'candidate', label: 'Candidate (C̃ₜ)', act: 'tanh(·)', color: '#d97706' },
  { key: 'output', label: 'Output Gate (oₜ)', act: 'σ(·)', color: '#e11d48' }
];

export default function LSTMLab() {
  const [presetKey, setPresetKey] = useState('lectureWorked');
  const [cPrev, setCPrev] = useState(LSTM_PRESETS.lectureWorked.cPrev);
  const [hPrev, setHPrev] = useState(LSTM_PRESETS.lectureWorked.hPrev);
  const [x, setX] = useState(LSTM_PRESETS.lectureWorked.x);
  const [params, setParams] = useState(LSTM_PRESETS.lectureWorked.params);
  const [nextX, setNextX] = useState(0.0);
  const [stepLabelNum, setStepLabelNum] = useState(1);

  const [focusStep, setFocusStep] = useState(0); // 0=All, 1=Forget, 2=Input&Cand, 3=CellUpdate, 4=Output
  const [isWalking, setIsWalking] = useState(false);
  const [bottomTab, setBottomTab] = useState('derivation'); // 'derivation' | 'summary' | 'sequence'
  const [seqInputs, setSeqInputs] = useState([2.0, 0.0, -1.0, 1.5]);

  const res = useMemo(
    () => computeLSTMCellStep(cPrev, hPrev, x, params),
    [cPrev, hPrev, x, params]
  );

  const seqTrace = useMemo(
    () => runLSTMSequence(cPrev, hPrev, seqInputs, params),
    [cPrev, hPrev, seqInputs, params]
  );

  useEffect(() => {
    if (!isWalking) return undefined;
    const id = setInterval(() => {
      setFocusStep((prev) => {
        if (prev >= 4) {
          setIsWalking(false);
          return 0;
        }
        return prev + 1;
      });
    }, 1500);
    return () => clearInterval(id);
  }, [isWalking]);

  const loadPreset = (key) => {
    const p = LSTM_PRESETS[key];
    setIsWalking(false);
    setPresetKey(key);
    setCPrev(p.cPrev);
    setHPrev(p.hPrev);
    setX(p.x);
    setParams(JSON.parse(JSON.stringify(p.params)));
    setStepLabelNum(key === 'practiceProb1' ? 2 : 1);
    setFocusStep(0);
  };

  const handleParamEdit = (gateKey, field, rawVal) => {
    const n = parseFloat(rawVal);
    setParams((prev) => ({
      ...prev,
      [gateKey]: {
        ...prev[gateKey],
        [field]: Number.isNaN(n) ? 0 : n
      }
    }));
  };

  const handleAdvanceStep = () => {
    setCPrev(Number(res.ct.toFixed(3)));
    setHPrev(Number(res.ht.toFixed(3)));
    setX(Number(nextX) || 0);
    setStepLabelNum((n) => n + 1);
    setFocusStep(0);
  };

  const gateOpacity = (stepIds) => {
    if (focusStep === 0) return 1;
    return stepIds.includes(focusStep) ? 1 : 0.25;
  };

  return (
    <div className="ml-lab-grid">
      {/* Left Control Panel */}
      <div className="ml-lab-panel">
        <h3 className="ml-panel-title">LSTM Cell Parameters</h3>

        <div className="ml-sub-heading" style={{ marginTop: 0 }}>
          Lecture Presets
        </div>
        <div className="ml-pill-group">
          {Object.values(LSTM_PRESETS).map((p) => (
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

        <div className="ml-sub-heading">Incoming States &amp; Input (Step t={stepLabelNum})</div>
        {[
          { label: 'Cₜ₋₁ (Long-Term Memory)', val: cPrev, set: setCPrev, min: -4, max: 4 },
          { label: 'hₜ₋₁ (Short-Term Memory)', val: hPrev, set: setHPrev, min: -2, max: 2 },
          { label: 'xₜ (Current Observation)', val: x, set: setX, min: -4, max: 4 }
        ].map((item) => (
          <div key={item.label} className="ml-slider-num-row">
            <div className="ml-field" style={{ marginBottom: 0 }}>
              <label>
                {item.label} <strong>{fmt(item.val, 2)}</strong>
              </label>
              <input
                type="range"
                className="ml-range"
                min={item.min}
                max={item.max}
                step="0.05"
                value={item.val}
                onChange={(e) => item.set(parseFloat(e.target.value) || 0)}
              />
            </div>
            <input
              type="number"
              step="0.05"
              className="ml-input ml-compact-num"
              value={item.val}
              onChange={(e) => item.set(parseFloat(e.target.value) || 0)}
            />
          </div>
        ))}

        {/* Practice Exercise Quick Advance Card */}
        <div className="ml-advance-card">
          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--color-text-main)' }}>
            Advance to Step t + 1 (Problem 1 Check)
          </div>
          <div style={{ fontSize: '0.73rem', color: 'var(--color-text-muted)', marginBottom: 6 }}>
            Promotes Cₜ={fmt(res.ct, 3)}, hₜ={fmt(res.ht, 3)} into the next step with xₜ₊₁:
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input
              type="number"
              step="0.1"
              className="ml-input"
              style={{ width: 90 }}
              value={nextX}
              onChange={(e) => setNextX(parseFloat(e.target.value) || 0)}
              aria-label="Next input x(t+1)"
            />
            <button type="button" className="ml-btn ml-btn-primary ml-btn-sm" onClick={handleAdvanceStep}>
              Next Step <ArrowRight size={13} />
            </button>
          </div>
        </div>

        <div className="ml-sub-heading">Editable Table 1 (Gate Weights &amp; Biases)</div>
        <div className="ml-bp-table-scroll">
          <table className="ml-weight-table">
            <thead>
              <tr>
                <th>Gate</th>
                <th>Wₕ</th>
                <th>Wₓ</th>
                <th>b</th>
              </tr>
            </thead>
            <tbody>
              {GATE_META.map((g) => (
                <tr key={g.key}>
                  <td style={{ borderLeft: `3px solid ${g.color}`, fontWeight: 700 }}>
                    {g.label.split(' ')[0]}
                  </td>
                  <td>
                    <input
                      type="number"
                      step="0.05"
                      className="ml-cell-num-input"
                      value={params[g.key].wh}
                      onChange={(e) => handleParamEdit(g.key, 'wh', e.target.value)}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      step="0.05"
                      className="ml-cell-num-input"
                      value={params[g.key].wx}
                      onChange={(e) => handleParamEdit(g.key, 'wx', e.target.value)}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      step="0.05"
                      className="ml-cell-num-input"
                      value={params[g.key].b}
                      onChange={(e) => handleParamEdit(g.key, 'b', e.target.value)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="ml-btn-row">
          <button type="button" className="ml-btn" onClick={() => loadPreset(presetKey)}>
            <RotateCcw size={14} /> Reset Preset
          </button>
        </div>
      </div>

      {/* Right Interactive Diagram & Step Breakdown */}
      <div className="ml-lab-panel">
        <div className="ml-stats-strip">
          <span className="ml-stat-chip">
            Forget fₜ: <strong style={{ color: '#2563eb' }}>{res.forgetPct.toFixed(1)}%</strong>
          </span>
          <span className="ml-stat-chip">
            Input iₜ: <strong style={{ color: '#16a34a' }}>{res.inputPct.toFixed(1)}%</strong>
          </span>
          <span className="ml-stat-chip">
            Output oₜ: <strong style={{ color: '#e11d48' }}>{res.outputPct.toFixed(1)}%</strong>
          </span>
          <span className="ml-stat-chip">
            New Cₜ: <strong style={{ color: '#059669' }}>{fmt(res.ct, 3)}</strong>
          </span>
          <span className="ml-stat-chip">
            New hₜ: <strong style={{ color: '#e11d48' }}>{fmt(res.ht, 3)}</strong>
          </span>
        </div>

        <div className="ml-context-banner">{LSTM_PRESETS[presetKey]?.description}</div>

        {/* Step-by-Step Walkthrough Bar */}
        <div className="ml-flow-toolbar">
          <div className="ml-pill-group">
            {[
              { id: 0, label: 'All Gates' },
              { id: 1, label: '1. Forget' },
              { id: 2, label: '2. Input & C̃' },
              { id: 3, label: '3. Cell Cₜ' },
              { id: 4, label: '4. Output & hₜ' }
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                className={`ml-pill ${focusStep === st.id ? 'active' : ''}`}
                onClick={() => {
                  setIsWalking(false);
                  setFocusStep(st.id);
                }}
              >
                {st.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="ml-btn ml-btn-primary ml-btn-sm"
            onClick={() => {
              if (!isWalking) setFocusStep(1);
              setIsWalking((w) => !w);
            }}
          >
            {isWalking ? <Pause size={13} /> : <Play size={13} />}
            {isWalking ? 'Pause Walkthrough' : 'Play Walkthrough'}
          </button>
        </div>

        {/* Color-Coded LSTM Cell Architecture Diagram (Combines Fig. 1 & Fig. 2) */}
        <div className="ml-svg-stage">
          <svg viewBox="0 0 820 385" role="img" aria-label="Interactive LSTM Cell Diagram">
            <defs>
              <marker id="lstm-arr" markerWidth="7" markerHeight="6" refX="6" refY="3" orient="auto">
                <polygon points="0 0, 7 3, 0 6" fill="#475569" />
              </marker>
              <marker id="lstm-arr-g" markerWidth="7" markerHeight="6" refX="6" refY="3" orient="auto">
                <polygon points="0 0, 7 3, 0 6" fill="#059669" />
              </marker>
            </defs>

            {/* Cell Outer Boundary */}
            <rect
              x="92"
              y="22"
              width="610"
              height="274"
              rx="16"
              fill="var(--color-bg)"
              stroke="var(--color-border)"
              strokeWidth="2"
              strokeDasharray="6 4"
            />
            <text x="112" y="42" fontSize="10.5" fontWeight="700" fill="var(--color-text-muted)">
              LSTM Cell (Click any gate to inspect its math)
            </text>

            {/* === Top Highway: Long-Term Cell State C_{t-1} -> C_t === */}
            <g opacity={gateOpacity([1, 3])}>
              <rect x="10" y="54" width="76" height="44" rx="8" fill="#ecfdf5" stroke="#059669" strokeWidth="2" />
              <text x="48" y="72" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#047857">
                Cₜ₋₁ (LTM)
              </text>
              <text x="48" y="89" textAnchor="middle" fontSize="13" fontWeight="800" fill="#065f46">
                {fmt(res.cPrev, 2)}
              </text>
              <line x1="86" y1="76" x2="178" y2="76" stroke="#059669" strokeWidth="3" markerEnd="url(#lstm-arr-g)" />

              {/* Forget multiply node */}
              <circle cx="200" cy="76" r="19" fill="#ffffff" stroke="#059669" strokeWidth="2.5" />
              <text x="200" y="82" textAnchor="middle" fontSize="16" fontWeight="800" fill="#047857">
                ×
              </text>

              {/* Retained memory badge */}
              <line x1="219" y1="76" x2="365" y2="76" stroke="#059669" strokeWidth="3" markerEnd="url(#lstm-arr-g)" />
              <rect x="255" y="51" width="76" height="20" rx="5" fill="#d1fae5" stroke="#059669" />
              <text x="293" y="64" textAnchor="middle" fontSize="10" fontWeight="800" fill="#065f46">
                {fmt(res.retainedMemory, 3)}
              </text>
            </g>

            {/* Cell state sum node & C_t */}
            <g opacity={gateOpacity([2, 3, 4])}>
              <circle cx="388" cy="76" r="20" fill="#ffffff" stroke="#059669" strokeWidth="2.8" />
              <text x="388" y="82" textAnchor="middle" fontSize="18" fontWeight="800" fill="#047857">
                +
              </text>
              <line x1="408" y1="76" x2="718" y2="76" stroke="#059669" strokeWidth="3.2" markerEnd="url(#lstm-arr-g)" />

              <rect x="722" y="54" width="88" height="44" rx="8" fill="#059669" stroke="#ffffff" strokeWidth="2" />
              <text x="766" y="72" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#d1fae5">
                New Cₜ (LTM)
              </text>
              <text x="766" y="89" textAnchor="middle" fontSize="13.5" fontWeight="800" fill="#ffffff">
                {fmt(res.ct, 3)}
              </text>
            </g>

            {/* === Gate 1: Forget Gate === */}
            <g
              style={{ cursor: 'pointer' }}
              opacity={gateOpacity([1])}
              onClick={() => setFocusStep(focusStep === 1 ? 0 : 1)}
            >
              <rect x="136" y="160" width="128" height="82" rx="10" fill="#eff6ff" stroke="#2563eb" strokeWidth="2.2" />
              <text x="200" y="180" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#1d4ed8">
                1. Forget Gate
              </text>
              <text x="200" y="198" textAnchor="middle" fontSize="9.5" fill="#1e40af">
                σ({fmt(res.zf, 2)})
              </text>
              <text x="200" y="218" textAnchor="middle" fontSize="14" fontWeight="800" fill="#1e3a8a">
                fₜ = {fmt(res.ft, 3)}
              </text>
              <text x="200" y="233" textAnchor="middle" fontSize="8.5" fontWeight="600" fill="#2563eb">
                Retains {res.forgetPct.toFixed(1)}%
              </text>
              <line x1="200" y1="160" x2="200" y2="99" stroke="#2563eb" strokeWidth="2.2" markerEnd="url(#lstm-arr)" />
            </g>

            {/* === Gate 2: Input Gate & Candidate === */}
            <g
              style={{ cursor: 'pointer' }}
              opacity={gateOpacity([2, 3])}
              onClick={() => setFocusStep(focusStep === 2 ? 0 : 2)}
            >
              {/* Input Gate */}
              <rect x="284" y="160" width="108" height="82" rx="10" fill="#f0fdf4" stroke="#16a34a" strokeWidth="2.2" />
              <text x="338" y="180" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#15803d">
                2a. Input Gate
              </text>
              <text x="338" y="198" textAnchor="middle" fontSize="9.5" fill="#166534">
                σ({fmt(res.zi, 2)})
              </text>
              <text x="338" y="218" textAnchor="middle" fontSize="14" fontWeight="800" fill="#14532d">
                iₜ = {fmt(res.it, 3)}
              </text>
              <text x="338" y="233" textAnchor="middle" fontSize="8.5" fontWeight="600" fill="#16a34a">
                Keep {res.inputPct.toFixed(1)}%
              </text>

              {/* Candidate Memory */}
              <rect x="410" y="160" width="114" height="82" rx="10" fill="#fffbeb" stroke="#d97706" strokeWidth="2.2" />
              <text x="467" y="180" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#b45309">
                2b. Candidate
              </text>
              <text x="467" y="198" textAnchor="middle" fontSize="9.5" fill="#92400e">
                tanh({fmt(res.zc, 2)})
              </text>
              <text x="467" y="218" textAnchor="middle" fontSize="14" fontWeight="800" fill="#78350f">
                C̃ₜ = {fmt(res.cTilde, 3)}
              </text>
              <text x="467" y="233" textAnchor="middle" fontSize="8.5" fontWeight="600" fill="#d97706">
                Proposed update
              </text>

              {/* Multiply node combining i_t and C~_t */}
              <path d="M 338 160 L 338 128 L 368 128" fill="none" stroke="#16a34a" strokeWidth="2.1" markerEnd="url(#lstm-arr)" />
              <path d="M 467 160 L 467 128 L 408 128" fill="none" stroke="#d97706" strokeWidth="2.1" markerEnd="url(#lstm-arr)" />
              <circle cx="388" cy="128" r="16" fill="#ffffff" stroke="#d97706" strokeWidth="2.2" />
              <text x="388" y="133" textAnchor="middle" fontSize="14" fontWeight="800" fill="#92400e">
                ×
              </text>

              {/* Arrow up into cell sum */}
              <line x1="388" y1="112" x2="388" y2="99" stroke="#059669" strokeWidth="2.2" markerEnd="url(#lstm-arr-g)" />
              <rect x="410" y="96" width="54" height="17" rx="4" fill="#fef3c7" stroke="#d97706" />
              <text x="437" y="108" textAnchor="middle" fontSize="9.2" fontWeight="800" fill="#92400e">
                {fmt(res.gatedCandidate, 3)}
              </text>
            </g>

            {/* === Gate 4: Output Gate & h_t === */}
            <g
              style={{ cursor: 'pointer' }}
              opacity={gateOpacity([4])}
              onClick={() => setFocusStep(focusStep === 4 ? 0 : 4)}
            >
              <rect x="546" y="160" width="128" height="82" rx="10" fill="#fff1f2" stroke="#e11d48" strokeWidth="2.2" />
              <text x="610" y="180" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#be123c">
                4. Output Gate
              </text>
              <text x="610" y="198" textAnchor="middle" fontSize="9.5" fill="#9f1239">
                σ({fmt(res.zo, 2)})
              </text>
              <text x="610" y="218" textAnchor="middle" fontSize="14" fontWeight="800" fill="#881337">
                oₜ = {fmt(res.ot, 3)}
              </text>
              <text x="610" y="233" textAnchor="middle" fontSize="8.5" fontWeight="600" fill="#e11d48">
                Exposes {res.outputPct.toFixed(1)}%
              </text>

              {/* Tap from C_t -> tanh(C_t) -> multiply */}
              <line x1="650" y1="76" x2="650" y2="108" stroke="#059669" strokeWidth="2.2" markerEnd="url(#lstm-arr-g)" />
              <rect x="610" y="110" width="80" height="32" rx="6" fill="#d1fae5" stroke="#059669" strokeWidth="1.6" />
              <text x="650" y="123" textAnchor="middle" fontSize="8.3" fontWeight="700" fill="#065f46">
                tanh({fmt(res.ct, 2)})
              </text>
              <text x="650" y="136" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#065f46">
                {fmt(res.tanhCt, 3)}
              </text>

              {/* Multiply node for h_t */}
              <line x1="674" y1="201" x2="718" y2="201" stroke="#e11d48" strokeWidth="2.2" markerEnd="url(#lstm-arr)" />
              <path d="M 690 126 L 738 126 L 738 180" fill="none" stroke="#059669" strokeWidth="2.2" markerEnd="url(#lstm-arr-g)" />
              <circle cx="738" cy="201" r="18" fill="#ffffff" stroke="#e11d48" strokeWidth="2.5" />
              <text x="738" y="207" textAnchor="middle" fontSize="16" fontWeight="800" fill="#be123c">
                ×
              </text>
              <line x1="738" y1="219" x2="738" y2="288" stroke="#e11d48" strokeWidth="2.6" markerEnd="url(#lstm-arr)" />

              {/* New h_t output box */}
              <rect x="708" y="294" width="102" height="46" rx="8" fill="#e11d48" stroke="#ffffff" strokeWidth="2" />
              <text x="759" y="313" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#ffe4e6">
                New hₜ (STM)
              </text>
              <text x="759" y="331" textAnchor="middle" fontSize="13.5" fontWeight="800" fill="#ffffff">
                {fmt(res.ht, 3)}
              </text>
            </g>

            {/* === Bottom Shared Bus: h_{t-1} and x_t === */}
            <g>
              <rect x="10" y="286" width="84" height="44" rx="8" fill="#f3e8ff" stroke="#7c3aed" strokeWidth="2" />
              <text x="52" y="304" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#6d28d9">
                hₜ₋₁ (STM)
              </text>
              <text x="52" y="321" textAnchor="middle" fontSize="13" fontWeight="800" fill="#4c1d95">
                {fmt(res.hPrev, 2)}
              </text>

              <rect x="10" y="338" width="84" height="40" rx="8" fill="#eff6ff" stroke="#2563eb" strokeWidth="2" />
              <text x="52" y="355" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#1d4ed8">
                Input xₜ
              </text>
              <text x="52" y="370" textAnchor="middle" fontSize="12.5" fontWeight="800" fill="#1e3a8a">
                {fmt(res.x, 2)}
              </text>

              {/* Bus lines feeding all 4 gates */}
              <path d="M 94 308 L 610 308" fill="none" stroke="#7c3aed" strokeWidth="2.2" />
              <path d="M 94 358 L 618 358" fill="none" stroke="#2563eb" strokeWidth="2.2" />
              {[200, 338, 467, 610].map((gx) => (
                <g key={gx}>
                  <line x1={gx - 6} y1="308" x2={gx - 6} y2="246" stroke="#7c3aed" strokeWidth="1.6" markerEnd="url(#lstm-arr)" />
                  <line x1={gx + 8} y1="358" x2={gx + 8} y2="246" stroke="#2563eb" strokeWidth="1.6" markerEnd="url(#lstm-arr)" />
                </g>
              ))}
            </g>
          </svg>
        </div>

        {/* Bottom Tabs */}
        <div className="ml-view-tabs">
          <button
            type="button"
            className={`ml-pill ${bottomTab === 'derivation' ? 'active' : ''}`}
            onClick={() => setBottomTab('derivation')}
          >
            Step-by-Step Derivation (Sec. 3.1–3.4)
          </button>
          <button
            type="button"
            className={`ml-pill ${bottomTab === 'summary' ? 'active' : ''}`}
            onClick={() => setBottomTab('summary')}
          >
            Summary Table (Sec. 4)
          </button>
          <button
            type="button"
            className={`ml-pill ${bottomTab === 'sequence' ? 'active' : ''}`}
            onClick={() => setBottomTab('sequence')}
          >
            Multi-Step Sequence Unroll
          </button>
        </div>

        {bottomTab === 'derivation' && (
          <div className="ml-eq-grid">
            {/* 3.1 Forget Gate */}
            <div
              className={`ml-eq-card ${focusStep === 1 ? 'is-highlight' : ''}`}
              style={{ '--eq-accent': '#2563eb' }}
              onClick={() => setFocusStep(1)}
            >
              <div className="ml-eq-header">
                <span className="ml-eq-step-num">3.1 Forget Gate (fₜ)</span>
                <span className="ml-var-chip is-forget">fₜ = {fmt(res.ft, 3)}</span>
              </div>
              <div className="ml-eq-symbolic">fₜ = σ(Wₕ·hₜ₋₁ + Wₓ·xₜ + b_f)</div>
              <div className="ml-eq-subst">z_f = {res.derivations.zfSubst}</div>
              <div className="ml-eq-subst">{res.derivations.ftSubst}</div>
              <div className="ml-gate-meter">
                <div className="ml-gate-meter-fill" style={{ width: `${res.forgetPct}%`, background: '#2563eb' }} />
              </div>
              <div className="ml-eq-note">
                Retains <strong>{res.forgetPct.toFixed(1)}%</strong> of Cₜ₋₁:{' '}
                <span className="ml-mono">{res.derivations.retainedSubst}</span>
              </div>
            </div>

            {/* 3.2 Input Gate & Candidate */}
            <div
              className={`ml-eq-card ${focusStep === 2 ? 'is-highlight' : ''}`}
              style={{ '--eq-accent': '#16a34a' }}
              onClick={() => setFocusStep(2)}
            >
              <div className="ml-eq-header">
                <span className="ml-eq-step-num">3.2 Input Gate &amp; Candidate</span>
                <span className="ml-var-chip is-cand">+{fmt(res.gatedCandidate, 3)}</span>
              </div>
              <div className="ml-eq-symbolic">iₜ = σ(zᵢ), C̃ₜ = tanh(z_c), Update = iₜ · C̃ₜ</div>
              <div className="ml-eq-subst">z_i = {res.derivations.ziSubst} &rarr; iₜ = {fmt(res.it, 3)}</div>
              <div className="ml-eq-subst">z_c = {res.derivations.zcSubst} &rarr; C̃ₜ = {fmt(res.cTilde, 3)}</div>
              <div className="ml-gate-meter">
                <div className="ml-gate-meter-fill" style={{ width: `${res.inputPct}%`, background: '#16a34a' }} />
              </div>
              <div className="ml-eq-note">
                Writes <strong>{res.inputPct.toFixed(1)}%</strong> of candidate:{' '}
                <span className="ml-mono">{res.derivations.gatedCandSubst}</span>
              </div>
            </div>

            {/* 3.3 Cell State Update */}
            <div
              className={`ml-eq-card ${focusStep === 3 ? 'is-highlight' : ''}`}
              style={{ '--eq-accent': '#059669' }}
              onClick={() => setFocusStep(3)}
            >
              <div className="ml-eq-header">
                <span className="ml-eq-step-num">3.3 Cell State Update (LTM)</span>
                <span className="ml-var-chip is-cell">Cₜ = {fmt(res.ct, 3)}</span>
              </div>
              <div className="ml-eq-symbolic">Cₜ = (Cₜ₋₁ · fₜ) + (iₜ · C̃ₜ)</div>
              <div className="ml-eq-subst">{res.derivations.ctSubst}</div>
              <div className="ml-eq-note">
                Additive update highway prevents exponential vanishing/exploding of long-term memory across steps.
              </div>
            </div>

            {/* 3.4 Output Gate & Hidden State */}
            <div
              className={`ml-eq-card ${focusStep === 4 ? 'is-highlight' : ''}`}
              style={{ '--eq-accent': '#e11d48' }}
              onClick={() => setFocusStep(4)}
            >
              <div className="ml-eq-header">
                <span className="ml-eq-step-num">3.4 Output Gate &amp; hₜ (STM)</span>
                <span className="ml-var-chip is-output">hₜ = {fmt(res.ht, 3)}</span>
              </div>
              <div className="ml-eq-symbolic">oₜ = σ(z_o), hₜ = oₜ · tanh(Cₜ)</div>
              <div className="ml-eq-subst">z_o = {res.derivations.zoSubst} &rarr; oₜ = {fmt(res.ot, 3)}</div>
              <div className="ml-eq-subst">hₜ = {res.derivations.htSubst}</div>
              <div className="ml-gate-meter">
                <div className="ml-gate-meter-fill" style={{ width: `${res.outputPct}%`, background: '#e11d48' }} />
              </div>
              <div className="ml-eq-note">
                Exposes <strong>{res.outputPct.toFixed(1)}%</strong> of tanh(Cₜ) as short-term memory output.
              </div>
            </div>
          </div>
        )}

        {bottomTab === 'summary' && (
          <div className="ml-bp-layer-card">
            <div className="ml-bp-layer-header">
              <span className="ml-bp-layer-title">Summary of Computed Quantities</span>
              <span className="ml-bp-step-badge">Full precision (≈ 3-dec lecture notes)</span>
            </div>
            <div className="ml-bp-table-scroll">
              <table className="ml-bp-table">
                <thead>
                  <tr>
                    <th>Quantity</th>
                    <th>Symbol</th>
                    <th>Value</th>
                    <th>Functional Role</th>
                  </tr>
                </thead>
                <tbody>
                  {res.summaryRows.map((row) => (
                    <tr
                      key={row.symbol}
                      style={row.highlight ? { background: 'var(--color-primary-light)' } : undefined}
                    >
                      <td>
                        <strong>{row.quantity}</strong>
                      </td>
                      <td className="ml-mono">{row.symbol}</td>
                      <td className="ml-mono">
                        <strong>{fmt(row.value, 3)}</strong>
                      </td>
                      <td>{row.role}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {bottomTab === 'sequence' && (
          <div className="ml-bp-layer-card">
            <div className="ml-bp-layer-header">
              <span className="ml-bp-layer-title">Multi-Step Sequence Memory Trajectory</span>
              <button
                type="button"
                className="ml-btn ml-btn-sm"
                onClick={() => seqInputs.length < 7 && setSeqInputs((prev) => [...prev, 0.5])}
                disabled={seqInputs.length >= 7}
              >
                <Plus size={12} /> Add Step
              </button>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              {seqInputs.map((val, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    background: 'var(--color-bg)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 6,
                    padding: '4px 7px'
                  }}
                >
                  <span style={{ fontSize: '0.74rem', fontWeight: 700 }}>x{idx + 1}:</span>
                  <input
                    type="number"
                    step="0.2"
                    className="ml-cell-num-input"
                    value={val}
                    onChange={(e) => {
                      const n = parseFloat(e.target.value);
                      setSeqInputs((prev) =>
                        prev.map((v, i) => (i === idx ? (Number.isNaN(n) ? 0 : n) : v))
                      );
                    }}
                  />
                  {seqInputs.length > 2 && (
                    <button
                      type="button"
                      className="ml-btn ml-btn-sm"
                      style={{ padding: '2px 4px' }}
                      onClick={() => setSeqInputs((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 size={10} />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="ml-svg-stage">
              <svg viewBox="0 0 600 190" role="img" aria-label="LSTM Cell State vs Hidden State Trajectory">
                {(() => {
                  const allVals = [cPrev, hPrev, ...seqTrace.flatMap((s) => [s.ct, s.ht])];
                  const minY = Math.min(-1, ...allVals) - 0.3;
                  const maxY = Math.max(1.5, ...allVals) + 0.3;
                  const totalPts = seqTrace.length + 1;
                  const padL = 44;
                  const padR = 24;
                  const padT = 22;
                  const padB = 34;
                  const w = 600 - padL - padR;
                  const h = 190 - padT - padB;
                  const toX = (i) => padL + (i / Math.max(1, totalPts - 1)) * w;
                  const toY = (v) => padT + h - ((v - minY) / Math.max(0.01, maxY - minY)) * h;

                  const cPts = [cPrev, ...seqTrace.map((s) => s.ct)];
                  const hPts = [hPrev, ...seqTrace.map((s) => s.ht)];
                  const zeroY = toY(0);

                  return (
                    <>
                      <line x1={padL} y1={zeroY} x2={padL + w} y2={zeroY} stroke="var(--color-border)" strokeDasharray="4 3" />
                      <polyline
                        fill="none"
                        stroke="#059669"
                        strokeWidth="2.8"
                        points={cPts.map((v, i) => `${toX(i).toFixed(1)},${toY(v).toFixed(1)}`).join(' ')}
                      />
                      <polyline
                        fill="none"
                        stroke="#e11d48"
                        strokeWidth="2.8"
                        points={hPts.map((v, i) => `${toX(i).toFixed(1)},${toY(v).toFixed(1)}`).join(' ')}
                      />
                      {cPts.map((v, i) => (
                        <g key={`c-${i}`}>
                          <circle cx={toX(i)} cy={toY(v)} r="4.5" fill="#059669" stroke="#fff" strokeWidth="1.5" />
                          <text x={toX(i)} y={toY(v) - 8} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#059669">
                            {fmt(v, 2)}
                          </text>
                        </g>
                      ))}
                      {hPts.map((v, i) => (
                        <g key={`h-${i}`}>
                          <circle cx={toX(i)} cy={toY(v)} r="4.5" fill="#e11d48" stroke="#fff" strokeWidth="1.5" />
                          <text x={toX(i)} y={toY(v) + 14} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#e11d48">
                            {fmt(v, 2)}
                          </text>
                          <text x={toX(i)} y={180} textAnchor="middle" fontSize="9.5" fill="var(--color-text-muted)">
                            {i === 0 ? 'Init' : `t=${i}`}
                          </text>
                        </g>
                      ))}
                    </>
                  );
                })()}
              </svg>
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 18, marginTop: 8, fontSize: '0.78rem', fontWeight: 700 }}>
              <span style={{ color: '#059669' }}>● Long-Term Cell State (Cₜ)</span>
              <span style={{ color: '#e11d48' }}>● Short-Term Hidden State (hₜ)</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
