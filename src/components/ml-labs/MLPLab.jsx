import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Play, Pause, RotateCcw, StepForward, FastForward, Trash2 } from 'lucide-react';
import ActivationPlot from './shared/ActivationPlot';
import {
  createMLPNetwork,
  forwardMLP,
  trainMLPEpoch,
  countMLPParameters
} from './shared/mlpEngine';

const MLP_PRESETS = {
  xor: {
    label: 'XOR Problem',
    hiddenLayers: 1,
    hiddenNeurons: 4,
    data: [
      { inputs: [0, 0], target: 0 },
      { inputs: [0, 1], target: 1 },
      { inputs: [1, 0], target: 1 },
      { inputs: [1, 1], target: 0 }
    ]
  },
  circle: {
    label: 'Concentric Ring',
    hiddenLayers: 2,
    hiddenNeurons: 5,
    data: [
      { inputs: [0.5, 0.5], target: 1 },
      { inputs: [0.35, 0.5], target: 1 },
      { inputs: [0.65, 0.5], target: 1 },
      { inputs: [0.5, 0.35], target: 1 },
      { inputs: [0.5, 0.65], target: 1 },
      { inputs: [0.05, 0.05], target: 0 },
      { inputs: [0.95, 0.05], target: 0 },
      { inputs: [0.05, 0.95], target: 0 },
      { inputs: [0.95, 0.95], target: 0 },
      { inputs: [0.5, 0.0], target: 0 },
      { inputs: [0.5, 1.0], target: 0 }
    ]
  },
  stripes: {
    label: 'Diagonal Stripes',
    hiddenLayers: 2,
    hiddenNeurons: 4,
    data: [
      { inputs: [0.1, 0.9], target: 0 },
      { inputs: [0.2, 0.8], target: 0 },
      { inputs: [0.45, 0.45], target: 1 },
      { inputs: [0.55, 0.55], target: 1 },
      { inputs: [0.3, 0.6], target: 1 },
      { inputs: [0.7, 0.3], target: 1 },
      { inputs: [0.85, 0.15], target: 0 },
      { inputs: [0.9, 0.1], target: 0 }
    ]
  },
  complex: {
    label: '6-Point Pattern',
    hiddenLayers: 2,
    hiddenNeurons: 5,
    data: [
      { inputs: [0, 0], target: 0 },
      { inputs: [0, 1], target: 1 },
      { inputs: [1, 0], target: 1 },
      { inputs: [1, 1], target: 0 },
      { inputs: [0.5, 0.5], target: 1 },
      { inputs: [0.2, 0.85], target: 0 }
    ]
  }
};

export default function MLPLab() {
  const [inputNeurons, setInputNeurons] = useState(2);
  const [hiddenLayers, setHiddenLayers] = useState(1);
  const [hiddenNeurons, setHiddenNeurons] = useState(4);
  const [outputNeurons, setOutputNeurons] = useState(1);
  const [learningRate, setLearningRate] = useState(0.75);
  const [activation, setActivation] = useState('sigmoid');
  const [epochsPerTick, setEpochsPerTick] = useState(10);

  const [presetKey, setPresetKey] = useState('xor');
  const [dataset, setDataset] = useState(MLP_PRESETS.xor.data);
  const [brushClass, setBrushClass] = useState(1);

  const layerSizes = useMemo(() => {
    const arr = [inputNeurons];
    for (let i = 0; i < hiddenLayers; i++) arr.push(hiddenNeurons);
    arr.push(outputNeurons);
    return arr;
  }, [inputNeurons, hiddenLayers, hiddenNeurons, outputNeurons]);

  const [seedCounter, setSeedCounter] = useState(1);
  const networkRef = useRef(createMLPNetwork([2, 4, 1], 1));
  const [, setRenderTick] = useState(0);
  const [epoch, setEpoch] = useState(0);
  const [mseLoss, setMseLoss] = useState(0.25);
  const [lossHistory, setLossHistory] = useState([]);
  const [isTraining, setIsTraining] = useState(false);
  const [activeTab, setActiveTab] = useState('boundary'); // 'boundary' | 'steps' | 'activation'
  const [hoveredNeuron, setHoveredNeuron] = useState(null); // { layer, index }
  const [lastTrace, setLastTrace] = useState(null);
  const [logs, setLogs] = useState([
    {
      id: 0,
      title: 'MLP Network Initialized',
      details: 'Click "Train Auto" or "+50 Epochs" to watch backpropagation carve a non-linear decision boundary.'
    }
  ]);

  const boundaryCanvasRef = useRef(null);

  const rebuildNetwork = useCallback((sizes, seedVal) => {
    setIsTraining(false);
    const net = createMLPNetwork(sizes, seedVal);
    networkRef.current = net;
    setEpoch(0);
    setLossHistory([]);
    const initFwd = forwardMLP(net, [0, 0], activation);
    setLastTrace({
      inputs: [0, 0],
      target: 0,
      output: initFwd.activations[initFwd.activations.length - 1][0],
      activations: initFwd.activations,
      sampleError: 0,
      maxDelta: 0
    });
    // Compute initial MSE
    let sq = 0;
    dataset.forEach((pt) => {
      const f = forwardMLP(net, pt.inputs, activation);
      const out = f.activations[f.activations.length - 1][0];
      sq += 0.5 * (out - pt.target) ** 2;
    });
    setMseLoss(dataset.length > 0 ? sq / dataset.length : 0);
    setLogs([
      {
        id: Date.now(),
        title: `Architecture [${sizes.join(' - ')}] Initialized`,
        details: `Ready for backpropagation with ${activation} hidden activations.`
      }
    ]);
    setRenderTick((t) => t + 1);
  }, [activation, dataset]);

  useEffect(() => {
    rebuildNetwork(layerSizes, seedCounter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layerSizes.join('-'), seedCounter]);

  const runEpochs = useCallback(
    (count) => {
      const net = networkRef.current;
      let latestRes = null;
      const newLosses = [];

      for (let e = 0; e < count; e++) {
        latestRes = trainMLPEpoch(net, dataset, learningRate, activation);
        if (e === count - 1 || (count >= 10 && (e + 1) % Math.max(1, Math.floor(count / 5)) === 0)) {
          newLosses.push(latestRes.mse);
        }
      }

      if (latestRes) {
        setEpoch((prev) => {
          const nextEp = prev + count;
          setLogs((old) => [
            ...old.slice(-29),
            {
              id: Date.now() + Math.random(),
              title: `Epoch ${nextEp} | MSE Loss: ${latestRes.mse.toFixed(5)}`,
              details: latestRes.lastTrace
                ? `Last sample [${latestRes.lastTrace.inputs.join(', ')}] -> y=${latestRes.lastTrace.output.toFixed(
                    4
                  )} (target ${latestRes.lastTrace.target}) | max |Δw|=${latestRes.lastTrace.maxDelta.toFixed(4)}`
                : 'Updated all layer weights via chain-rule gradients.'
            }
          ]);
          return nextEp;
        });
        setMseLoss(latestRes.mse);
        setLastTrace(latestRes.lastTrace);
        setLossHistory((prev) => [...prev, ...newLosses].slice(-80));
        setRenderTick((t) => t + 1);
      }
    },
    [dataset, learningRate, activation]
  );

  useEffect(() => {
    if (!isTraining) return undefined;
    const id = setInterval(() => {
      runEpochs(epochsPerTick);
    }, 180);
    return () => clearInterval(id);
  }, [isTraining, epochsPerTick, runEpochs]);

  // Draw Real Non-Linear 2D Decision Boundary Canvas
  useEffect(() => {
    if (activeTab !== 'boundary') return;
    const canvas = boundaryCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const minC = -0.25;
    const maxC = 1.25;

    const toPxX = (x) => ((x - minC) / (maxC - minC)) * W;
    const toPxY = (y) => H - ((y - minC) / (maxC - minC)) * H;

    const gridN = 44;
    const cw = W / gridN;
    const ch = H / gridN;
    const net = networkRef.current;

    for (let r = 0; r < gridN; r++) {
      for (let c = 0; c < gridN; c++) {
        const x1 = minC + ((c + 0.5) / gridN) * (maxC - minC);
        const x2 = maxC - ((r + 0.5) / gridN) * (maxC - minC);
        const { activations } = forwardMLP(net, [x1, x2], activation);
        const out = activations[activations.length - 1];
        const prob = out.length > 1 ? out[1] / Math.max(1e-6, out[0] + out[1]) : out[0];

        // Smooth interpolation red (0) -> neutral -> emerald (1)
        const dist = Math.abs(prob - 0.5) * 2;
        if (prob >= 0.5) {
          ctx.fillStyle = `rgba(16, 185, 129, ${(0.18 + dist * 0.55).toFixed(2)})`;
        } else {
          ctx.fillStyle = `rgba(239, 68, 68, ${(0.18 + dist * 0.55).toFixed(2)})`;
        }
        ctx.fillRect(c * cw, r * ch, cw + 0.6, ch + 0.6);
      }
    }

    // Subtle grid lines at 0 and 1
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.3)';
    ctx.lineWidth = 1;
    [0, 1].forEach((v) => {
      ctx.beginPath();
      ctx.moveTo(toPxX(v), 0);
      ctx.lineTo(toPxX(v), H);
      ctx.moveTo(0, toPxY(v));
      ctx.lineTo(W, toPxY(v));
      ctx.stroke();
    });

    // Data points
    dataset.forEach((pt) => {
      const px = toPxX(pt.inputs[0]);
      const py = toPxY(pt.inputs[1]);
      ctx.beginPath();
      ctx.arc(px, py, 7, 0, Math.PI * 2);
      ctx.fillStyle = pt.target >= 0.5 ? '#10b981' : '#ef4444';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    });
  }, [dataset, activation, activeTab, epoch, seedCounter, mseLoss]);

  const handleBoundaryCanvasClick = (e) => {
    const canvas = boundaryCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const minC = -0.25;
    const maxC = 1.25;
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const x1 = Number((minC + nx * (maxC - minC)).toFixed(2));
    const x2 = Number((maxC - ny * (maxC - minC)).toFixed(2));
    setDataset((prev) => [...prev, { inputs: [x1, x2], target: brushClass }]);
  };

  const handlePreset = (key) => {
    const preset = MLP_PRESETS[key];
    setIsTraining(false);
    setPresetKey(key);
    setDataset(preset.data);
    setHiddenLayers(preset.hiddenLayers);
    setHiddenNeurons(preset.hiddenNeurons);
    setSeedCounter((s) => s + 1);
  };

  const stats = countMLPParameters(layerSizes);
  const net = networkRef.current;
  const svgW = 620;
  const svgH = 260;

  // Compute node positions for SVG network diagram
  const nodeCoords = useMemo(() => {
    const padX = 68;
    const padY = 34;
    const usableW = svgW - padX * 2;
    const usableH = svgH - padY * 2;
    const numLayers = layerSizes.length;

    return layerSizes.map((count, lIdx) => {
      const x = numLayers === 1 ? svgW / 2 : padX + (lIdx / (numLayers - 1)) * usableW;
      const arr = [];
      for (let nIdx = 0; nIdx < count; nIdx++) {
        const y = count === 1 ? svgH / 2 : padY + (nIdx / (count - 1)) * usableH;
        arr.push({ x, y });
      }
      return arr;
    });
  }, [layerSizes]);

  const currentActivations = lastTrace ? lastTrace.activations : null;

  return (
    <div className="ml-lab-grid">
      {/* Left Configuration Panel */}
      <div className="ml-lab-panel">
        <h3 className="ml-panel-title">MLP Architecture & Training</h3>

        <div className="ml-controls-2col">
          <div className="ml-field">
            <label>
              Input Neurons <strong>{inputNeurons}</strong>
            </label>
            <input
              type="range"
              className="ml-range"
              min="2"
              max="4"
              value={inputNeurons}
              onChange={(e) => setInputNeurons(parseInt(e.target.value, 10))}
            />
          </div>
          <div className="ml-field">
            <label>
              Hidden Layers <strong>{hiddenLayers}</strong>
            </label>
            <input
              type="range"
              className="ml-range"
              min="1"
              max="3"
              value={hiddenLayers}
              onChange={(e) => setHiddenLayers(parseInt(e.target.value, 10))}
            />
          </div>
          <div className="ml-field">
            <label>
              Hidden Neurons <strong>{hiddenNeurons}</strong>
            </label>
            <input
              type="range"
              className="ml-range"
              min="2"
              max="8"
              value={hiddenNeurons}
              onChange={(e) => setHiddenNeurons(parseInt(e.target.value, 10))}
            />
          </div>
          <div className="ml-field">
            <label>
              Output Neurons <strong>{outputNeurons}</strong>
            </label>
            <input
              type="range"
              className="ml-range"
              min="1"
              max="2"
              value={outputNeurons}
              onChange={(e) => setOutputNeurons(parseInt(e.target.value, 10))}
            />
          </div>
        </div>

        <div className="ml-controls-3col">
          <div className="ml-field">
            <label>LR (α)</label>
            <input
              type="number"
              className="ml-input"
              step="0.05"
              min="0.01"
              max="2"
              value={learningRate}
              onChange={(e) => setLearningRate(Math.max(0.01, parseFloat(e.target.value) || 0.5))}
            />
          </div>
          <div className="ml-field">
            <label>Hidden Act.</label>
            <select
              className="ml-select"
              value={activation}
              onChange={(e) => setActivation(e.target.value)}
            >
              <option value="sigmoid">Sigmoid</option>
              <option value="tanh">Tanh</option>
              <option value="relu">ReLU</option>
            </select>
          </div>
          <div className="ml-field">
            <label>Epochs/Tick</label>
            <input
              type="number"
              className="ml-input"
              min="1"
              max="50"
              value={epochsPerTick}
              onChange={(e) => setEpochsPerTick(Math.max(1, parseInt(e.target.value, 10) || 10))}
            />
          </div>
        </div>

        <div className="ml-sub-heading">Non-Linear Benchmarks</div>
        <div className="ml-pill-group">
          {Object.entries(MLP_PRESETS).map(([k, p]) => (
            <button
              key={k}
              type="button"
              className={`ml-pill ${presetKey === k ? 'active' : ''}`}
              onClick={() => handlePreset(k)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="ml-btn-row">
          <button
            type="button"
            className="ml-btn ml-btn-primary"
            onClick={() => setIsTraining((p) => !p)}
          >
            {isTraining ? <Pause size={14} /> : <Play size={14} />}
            {isTraining ? 'Pause' : 'Train Auto'}
          </button>
          <button type="button" className="ml-btn" onClick={() => runEpochs(1)}>
            <StepForward size={14} /> +1 Epoch
          </button>
          <button type="button" className="ml-btn ml-btn-success" onClick={() => runEpochs(50)}>
            <FastForward size={14} /> +50 Epochs
          </button>
          <button
            type="button"
            className="ml-btn"
            onClick={() => setSeedCounter((s) => s + 1)}
          >
            <RotateCcw size={14} /> Reset
          </button>
        </div>

        <div
          className="ml-sub-heading"
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <span>Dataset ({dataset.length} pts)</span>
          <button
            type="button"
            className="ml-btn ml-btn-sm"
            onClick={() => setDataset(MLP_PRESETS[presetKey].data)}
            title="Restore preset points"
          >
            <Trash2 size={12} /> Restore
          </button>
        </div>
        <div style={{ maxHeight: '165px', overflowY: 'auto' }}>
          <table className="ml-dataset-table">
            <thead>
              <tr>
                <th>x₁</th>
                <th>x₂</th>
                <th>Target</th>
              </tr>
            </thead>
            <tbody>
              {dataset.map((row, idx) => (
                <tr key={idx}>
                  <td>{row.inputs[0]}</td>
                  <td>{row.inputs[1]}</td>
                  <td>{row.target}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Right Visualization Panel */}
      <div className="ml-lab-panel">
        <div className="ml-stats-strip">
          <span className="ml-stat-chip">
            Layers: <strong>{layerSizes.length}</strong>
          </span>
          <span className="ml-stat-chip">
            Neurons: <strong>{stats.totalNeurons}</strong>
          </span>
          <span className="ml-stat-chip">
            Parameters: <strong>{stats.totalParams}</strong>
          </span>
          <span className="ml-stat-chip">
            Epoch: <strong>{epoch}</strong>
          </span>
          <span className="ml-stat-chip">
            MSE Loss: <strong>{mseLoss.toFixed(4)}</strong>
          </span>
        </div>

        <div className="ml-status-banner">
          {hoveredNeuron ? (
            <span>
              <strong>
                {hoveredNeuron.layer === 0
                  ? `Input x${hoveredNeuron.index + 1}`
                  : hoveredNeuron.layer === layerSizes.length - 1
                  ? `Output y${hoveredNeuron.index + 1}`
                  : `Hidden L${hoveredNeuron.layer} N${hoveredNeuron.index + 1}`}
              </strong>
              {currentActivations &&
                currentActivations[hoveredNeuron.layer] &&
                ` · Activation = ${(currentActivations[hoveredNeuron.layer][hoveredNeuron.index] ?? 0).toFixed(4)}`}
              {hoveredNeuron.layer > 0 &&
                net.biases[hoveredNeuron.layer - 1] &&
                ` · Bias = ${net.biases[hoveredNeuron.layer - 1][hoveredNeuron.index].toFixed(3)}`}
            </span>
          ) : (
            <span>
              Hover any neuron in the network graph below to highlight its weights and live activation. Click inside the 2D boundary canvas to add custom points!
            </span>
          )}
        </div>

        {/* SVG Multi-Layer Network Graph */}
        <div className="ml-svg-stage">
          <svg viewBox={`0 0 ${svgW} ${svgH}`} role="img" aria-label="Multi-Layer Perceptron graph">
            {/* Edges */}
            {net.weights.map((layerW, lIdx) =>
              layerW.map((rowW, toIdx) =>
                rowW.map((wVal, fromIdx) => {
                  const p1 = nodeCoords[lIdx]?.[fromIdx];
                  const p2 = nodeCoords[lIdx + 1]?.[toIdx];
                  if (!p1 || !p2) return null;

                  const isHighlighted =
                    hoveredNeuron &&
                    ((hoveredNeuron.layer === lIdx && hoveredNeuron.index === fromIdx) ||
                      (hoveredNeuron.layer === lIdx + 1 && hoveredNeuron.index === toIdx));
                  const dimmed = hoveredNeuron && !isHighlighted;
                  const midX = (p1.x + p2.x) / 2;

                  return (
                    <path
                      key={`e-${lIdx}-${fromIdx}-${toIdx}`}
                      d={`M ${p1.x} ${p1.y} C ${midX} ${p1.y}, ${midX} ${p2.y}, ${p2.x} ${p2.y}`}
                      fill="none"
                      stroke={wVal >= 0 ? '#2563eb' : '#ef4444'}
                      strokeWidth={Math.min(4.2, 0.9 + Math.abs(wVal) * 1.15)}
                      strokeOpacity={dimmed ? 0.1 : isHighlighted ? 0.95 : 0.45}
                    />
                  );
                })
              )
            )}

            {/* Nodes */}
            {nodeCoords.map((layerNodes, lIdx) => {
              const isInput = lIdx === 0;
              const isOutput = lIdx === layerSizes.length - 1;
              const label = isInput
                ? 'Input'
                : isOutput
                ? 'Output'
                : `Hidden ${lIdx}`;

              return (
                <g key={`layer-${lIdx}`}>
                  <text
                    x={layerNodes[0]?.x || 0}
                    y={svgH - 8}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill="var(--color-text-muted)"
                  >
                    {label} ({layerNodes.length})
                  </text>
                  {layerNodes.map((pos, nIdx) => {
                    const actVal =
                      currentActivations?.[lIdx]?.[nIdx] !== undefined
                        ? currentActivations[lIdx][nIdx]
                        : null;
                    const fill = isInput
                      ? '#10b981'
                      : isOutput
                      ? '#ef4444'
                      : '#7c3aed';
                    const isHover =
                      hoveredNeuron &&
                      hoveredNeuron.layer === lIdx &&
                      hoveredNeuron.index === nIdx;

                    return (
                      <g
                        key={`n-${lIdx}-${nIdx}`}
                        style={{ cursor: 'pointer' }}
                        onMouseEnter={() => setHoveredNeuron({ layer: lIdx, index: nIdx })}
                        onMouseLeave={() => setHoveredNeuron(null)}
                      >
                        <circle
                          cx={pos.x}
                          cy={pos.y}
                          r={isHover ? 17 : 14}
                          fill={fill}
                          stroke={isHover ? '#f59e0b' : '#ffffff'}
                          strokeWidth={isHover ? 3 : 2}
                        />
                        <text
                          x={pos.x}
                          y={pos.y + 3.5}
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize="9.5"
                          fontWeight="700"
                        >
                          {actVal !== null ? actVal.toFixed(2) : isInput ? `x${nIdx + 1}` : isOutput ? `y${nIdx + 1}` : `h`}
                        </text>
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Sub-view Switcher */}
        <div className="ml-view-tabs">
          <button
            type="button"
            className={`ml-pill ${activeTab === 'boundary' ? 'active' : ''}`}
            onClick={() => setActiveTab('boundary')}
          >
            Decision Boundary & Loss Curve
          </button>
          <button
            type="button"
            className={`ml-pill ${activeTab === 'steps' ? 'active' : ''}`}
            onClick={() => setActiveTab('steps')}
          >
            Backpropagation Log ({logs.length})
          </button>
          <button
            type="button"
            className={`ml-pill ${activeTab === 'activation' ? 'active' : ''}`}
            onClick={() => setActiveTab('activation')}
          >
            Hidden Activation Function
          </button>
        </div>

        {activeTab === 'boundary' && (
          <div className="ml-split-viz">
            <div className="ml-canvas-box">
              <div
                style={{
                  width: '100%',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '6px'
                }}
              >
                <span style={{ fontSize: '0.8rem', fontWeight: 700 }}>
                  Non-Linear Decision Boundary
                </span>
                <div className="ml-pill-group">
                  <button
                    type="button"
                    className={`ml-pill ${brushClass === 0 ? 'active' : ''}`}
                    onClick={() => setBrushClass(0)}
                  >
                    + Class 0
                  </button>
                  <button
                    type="button"
                    className={`ml-pill ${brushClass === 1 ? 'active' : ''}`}
                    onClick={() => setBrushClass(1)}
                  >
                    + Class 1
                  </button>
                </div>
              </div>
              <canvas
                ref={boundaryCanvasRef}
                width={280}
                height={240}
                style={{ cursor: 'crosshair' }}
                onClick={handleBoundaryCanvasClick}
                title="Click to add a training point"
              />
              <span style={{ fontSize: '0.73rem', color: 'var(--color-text-muted)' }}>
                Click anywhere on the grid to add custom Class {brushClass} points.
              </span>
            </div>

            {/* Loss Curve SVG */}
            <div className="ml-canvas-box" style={{ alignItems: 'stretch' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, textAlign: 'center' }}>
                Training Loss (MSE over Epochs)
              </div>
              <div className="ml-svg-stage" style={{ flex: 1 }}>
                <svg viewBox="0 0 320 200" role="img" aria-label="MSE Loss Curve">
                  <line x1="34" y1="16" x2="34" y2="174" stroke="var(--color-border)" strokeWidth="1.5" />
                  <line x1="34" y1="174" x2="306" y2="174" stroke="var(--color-border)" strokeWidth="1.5" />
                  {lossHistory.length > 1 ? (
                    (() => {
                      const maxL = Math.max(0.28, ...lossHistory);
                      const pts = lossHistory
                        .map((val, idx) => {
                          const x = 34 + (idx / Math.max(1, lossHistory.length - 1)) * 270;
                          const y = 174 - (val / maxL) * 150;
                          return `${x.toFixed(1)},${y.toFixed(1)}`;
                        })
                        .join(' ');
                      return (
                        <polyline
                          fill="none"
                          stroke="#2563eb"
                          strokeWidth="2.4"
                          strokeLinejoin="round"
                          points={pts}
                        />
                      );
                    })()
                  ) : (
                    <text
                      x="170"
                      y="100"
                      textAnchor="middle"
                      fill="var(--color-text-muted)"
                      fontSize="11"
                    >
                      Train epochs to plot MSE convergence
                    </text>
                  )}
                  <text x="170" y="192" textAnchor="middle" fontSize="10" fill="var(--color-text-muted)">
                    Training Progress (Current Epoch: {epoch})
                  </text>
                </svg>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'steps' && (
          <div className="ml-steps-log">
            {logs
              .slice()
              .reverse()
              .map((entry) => (
                <div key={entry.id} className="ml-step-item is-update">
                  <div style={{ fontWeight: 700 }}>{entry.title}</div>
                  <div className="ml-mono" style={{ color: 'var(--color-text-muted)' }}>
                    {entry.details}
                  </div>
                </div>
              ))}
          </div>
        )}

        {activeTab === 'activation' && (
          <div style={{ maxWidth: '480px', margin: '0 auto' }}>
            <ActivationPlot type={activation} showDerivative height={175} />
          </div>
        )}
      </div>
    </div>
  );
}
