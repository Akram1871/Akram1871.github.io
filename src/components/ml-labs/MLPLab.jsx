import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  StepForward,
  FastForward,
  Trash2,
  ArrowLeftRight,
  GitCommitHorizontal
} from 'lucide-react';
import ActivationPlot from './shared/ActivationPlot';
import {
  INPUT_FEATURE_META,
  expandMLPInputs,
  createMLPNetwork,
  forwardMLP,
  stepMLPSample,
  trainMLPEpoch,
  computeDatasetMSE,
  countMLPParameters,
  neuronName,
  getWeightSeqNumber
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

function cleanZero(n, digits = 2) {
  const v = Number(n) || 0;
  return Math.abs(v) < 0.5 * 10 ** -digits ? 0 : v;
}

function fmtNum(n, digits = 3) {
  return cleanZero(n, digits).toFixed(digits);
}

function fmtSigned(n, digits = 3) {
  const v = cleanZero(n, digits);
  return `${v >= 0 ? '+' : ''}${v.toFixed(digits)}`;
}

function evalCubicBezier(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return {
    x: u ** 3 * p0.x + 3 * u ** 2 * t * p1.x + 3 * u * t ** 2 * p2.x + t ** 3 * p3.x,
    y: u ** 3 * p0.y + 3 * u ** 2 * t * p1.y + 3 * u * t ** 2 * p2.y + t ** 3 * p3.y
  };
}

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
  const [sampleCursor, setSampleCursor] = useState(0);
  const [mseLoss, setMseLoss] = useState(0.25);
  const [lossHistory, setLossHistory] = useState([]);
  const [isTraining, setIsTraining] = useState(false);

  const [activeTab, setActiveTab] = useState('steps'); // 'boundary' | 'steps' | 'activation'
  const [flowMode, setFlowMode] = useState('both'); // 'both' | 'backward' | 'forward'
  const [showEdgeLabels, setShowEdgeLabels] = useState(true);
  const [selectedBpLayer, setSelectedBpLayer] = useState('all'); // 'all' | weightLayerIdx string

  const [hoveredNeuron, setHoveredNeuron] = useState(null); // { layer, index }
  const [hoveredEdge, setHoveredEdge] = useState(null); // { lIdx, fromIdx, toIdx }
  const [lastTrace, setLastTrace] = useState(null);
  const [logs, setLogs] = useState([]);

  const boundaryCanvasRef = useRef(null);
  const stats = countMLPParameters(layerSizes);

  // Auto-adjust edge label default when architecture changes so dense graphs stay legible
  useEffect(() => {
    setShowEdgeLabels(stats.weightsCount <= 20);
    setSelectedBpLayer('all');
  }, [stats.weightsCount]);

  const rebuildNetwork = useCallback(
    (sizes, seedVal) => {
      setIsTraining(false);
      const net = createMLPNetwork(sizes, seedVal);
      networkRef.current = net;
      setEpoch(0);
      setSampleCursor(0);
      setLossHistory([]);
      // Run a preview sample trace (without mutating weights) by cloning a temporary copy
      const previewClone = JSON.parse(JSON.stringify(net));
      const sample0 = dataset[0] || { inputs: [0, 0], target: 0 };
      const preview = stepMLPSample(previewClone, sample0, learningRate, activation, 0);
      // Sync initial activations/gradients into trace while keeping initial weights displayed cleanly
      setLastTrace(preview.trace);
      const initMse = computeDatasetMSE(net, dataset, activation);
      setMseLoss(initMse);
      setLogs([
        {
          id: Date.now(),
          title: `Architecture [${sizes.join(' - ')}] Initialized`,
          details: `Initial MSE: ${initMse.toFixed(5)} · Sample 1 backprop preview ready.`
        }
      ]);
      setRenderTick((t) => t + 1);
    },
    [activation, dataset, learningRate]
  );

  useEffect(() => {
    rebuildNetwork(layerSizes, seedCounter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layerSizes.join('-'), seedCounter]);

  const runSingleSample = useCallback(
    (forcedIndex = null) => {
      if (dataset.length === 0) return;
      setIsTraining(false);
      const idx =
        forcedIndex !== null
          ? forcedIndex % dataset.length
          : sampleCursor % dataset.length;
      const net = networkRef.current;
      const res = stepMLPSample(net, dataset[idx], learningRate, activation, idx);
      const newMse = computeDatasetMSE(net, dataset, activation);

      setLastTrace(res.trace);
      setMseLoss(newMse);
      setSampleCursor((idx + 1) % dataset.length);
      if (idx + 1 >= dataset.length) {
        setEpoch((prev) => prev + 1);
      }
      setLogs((old) => [
        ...old.slice(-24),
        {
          id: Date.now() + Math.random(),
          title: `Sample ${idx + 1} Backprop | Sample Loss: ${res.sampleLoss.toFixed(5)} | Dataset MSE: ${newMse.toFixed(5)}`,
          details: `Input [${res.trace.expandedInputs.map((v) => v.toFixed(2)).join(', ')}] -> y=${
            res.trace.outputs.length > 1
              ? `[${res.trace.outputs.map((v) => fmtNum(v, 3)).join(', ')}]`
              : fmtNum(res.trace.output, 4)
          } (target ${
            res.trace.outputs.length > 1
              ? `[${res.trace.targets.join(', ')}]`
              : res.trace.target
          }) | max |Δw|=${res.trace.maxDelta.toFixed(4)}`
        }
      ]);
      setRenderTick((t) => t + 1);
    },
    [dataset, sampleCursor, learningRate, activation]
  );

  const runEpochs = useCallback(
    (count) => {
      const net = networkRef.current;
      let latestRes = null;
      const newLosses = [];

      for (let e = 0; e < count; e++) {
        latestRes = trainMLPEpoch(net, dataset, learningRate, activation);
        if (
          e === count - 1 ||
          (count >= 10 && (e + 1) % Math.max(1, Math.floor(count / 5)) === 0)
        ) {
          newLosses.push(latestRes.mse);
        }
      }

      if (latestRes) {
        setEpoch((prev) => {
          const nextEp = prev + count;
          setLogs((old) => [
            ...old.slice(-24),
            {
              id: Date.now() + Math.random(),
              title: `Epoch ${nextEp} | MSE Loss: ${latestRes.mse.toFixed(5)}`,
              details: latestRes.lastTrace
                ? `Last sample [${latestRes.lastTrace.expandedInputs
                    .map((v) => v.toFixed(2))
                    .join(', ')}] -> y=${
                    latestRes.lastTrace.outputs.length > 1
                      ? `[${latestRes.lastTrace.outputs.map((v) => fmtNum(v, 3)).join(', ')}]`
                      : fmtNum(latestRes.lastTrace.output, 4)
                  } (target ${
                    latestRes.lastTrace.outputs.length > 1
                      ? `[${latestRes.lastTrace.targets.join(', ')}]`
                      : latestRes.lastTrace.target
                  }) | max |Δw|=${latestRes.lastTrace.maxDelta.toFixed(4)}`
                : 'Updated all layer weights via chain-rule gradients.'
            }
          ]);
          return nextEp;
        });
        setMseLoss(latestRes.mse);
        setLastTrace(latestRes.lastTrace);
        setSampleCursor(0);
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

        const dist = Math.abs(prob - 0.5) * 2;
        if (prob >= 0.5) {
          ctx.fillStyle = `rgba(16, 185, 129, ${(0.18 + dist * 0.55).toFixed(2)})`;
        } else {
          ctx.fillStyle = `rgba(239, 68, 68, ${(0.18 + dist * 0.55).toFixed(2)})`;
        }
        ctx.fillRect(c * cw, r * ch, cw + 0.6, ch + 0.6);
      }
    }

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

  const net = networkRef.current;
  const svgW = 740;
  const svgH = 295;

  const nodeCoords = useMemo(() => {
    const padLeft = 80;
    const padRight = 162;
    const padY = 36;
    const usableW = svgW - padLeft - padRight;
    const usableH = svgH - padY * 2 - 14;
    const numLayers = layerSizes.length;

    return layerSizes.map((count, lIdx) => {
      const x = numLayers === 1 ? svgW / 2 : padLeft + (lIdx / (numLayers - 1)) * usableW;
      const arr = [];
      for (let nIdx = 0; nIdx < count; nIdx++) {
        const y = count === 1 ? (svgH - 14) / 2 : padY + (nIdx / (count - 1)) * usableH;
        arr.push({ x, y });
      }
      return arr;
    });
  }, [layerSizes]);

  const currentActivations = lastTrace ? lastTrace.activations : null;
  const showBackward = flowMode !== 'forward';

  // Status banner computation for hovered edge or neuron
  const bannerContent = useMemo(() => {
    if (hoveredEdge && lastTrace) {
      const { lIdx, fromIdx, toIdx } = hoveredEdge;
      const layerObj = lastTrace.backwardLayers?.find((b) => b.weightLayerIdx === lIdx);
      const upd = layerObj?.weightUpdates?.find(
        (u) => u.fromIdx === fromIdx && u.toIdx === toIdx
      );
      if (upd) {
        return (
          <span>
            <strong>{upd.weightName}</strong> ({upd.fromLabel} &rarr; {upd.toLabel}): ∂E/∂
            {upd.weightName} = δ({upd.toLabel}) &times; a({upd.fromLabel}) = {fmtNum(upd.delta, 4)}{' '}
            &times; {fmtNum(upd.prevA, 3)} = <strong>{fmtNum(upd.grad, 4)}</strong> &rarr; w:{' '}
            {fmtNum(upd.oldW, 4)} + ({fmtSigned(upd.deltaW, 4)}) ={' '}
            <strong>{fmtNum(upd.newW, 4)}</strong>
          </span>
        );
      }
    }

    if (hoveredNeuron) {
      const { layer, index } = hoveredNeuron;
      const label = neuronName(layer, index, layerSizes.length);
      const actVal = currentActivations?.[layer]?.[index];
      if (layer === 0) {
        return (
          <span>
            <strong>Input {label}</strong> (
            {INPUT_FEATURE_META[index]?.desc || `Feature ${index + 1}`}) &middot; Value ={' '}
            <strong>{actVal !== undefined ? actVal.toFixed(4) : '0.0000'}</strong>
          </span>
        );
      }
      const bLayer = lastTrace?.backwardLayers?.find((b) => b.targetLayerIdx === layer);
      const nGrad = bLayer?.neuronGradients?.[index];
      if (nGrad) {
        return (
          <span>
            <strong>{label}</strong> &middot; a={fmtNum(nGrad.a, 3)}, f&apos;(z)=
            {fmtNum(nGrad.da_dz, 3)}, <strong>δ={fmtNum(nGrad.delta, 4)}</strong> &middot; Bias:{' '}
            {fmtNum(nGrad.oldBias, 3)} &rarr; {fmtNum(nGrad.newBias, 3)} (Δb=
            {fmtSigned(nGrad.db, 4)})
          </span>
        );
      }
    }

    return (
      <span>
        <strong>Gradient Flow Legend:</strong>{' '}
        {flowMode === 'backward'
          ? 'Animated amber dashes flow Right → Left showing δ = ∂E/∂z and weight gradients ∂E/∂w.'
          : 'Blue/Red curves show positive/negative weights; amber dashed pulses flow Right → Left carrying δ gradients.'}{' '}
        Hover any neuron or connection, or click any dataset row to step 1 sample.
      </span>
    );
  }, [hoveredEdge, hoveredNeuron, lastTrace, layerSizes.length, currentActivations, flowMode]);

  const filteredBackwardLayers = useMemo(() => {
    if (!lastTrace?.backwardLayers) return [];
    if (selectedBpLayer === 'all') return lastTrace.backwardLayers;
    return lastTrace.backwardLayers.filter(
      (b) => String(b.weightLayerIdx) === String(selectedBpLayer)
    );
  }, [lastTrace, selectedBpLayer]);

  return (
    <div className="ml-lab-grid">
      {/* Left Configuration Panel */}
      <div className="ml-lab-panel">
        <h3 className="ml-panel-title">MLP Architecture &amp; Training</h3>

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
          <button
            type="button"
            className="ml-btn"
            onClick={() => runSingleSample()}
            title="Step forward + backward on 1 training sample"
          >
            <GitCommitHorizontal size={14} /> Step 1 Sample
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
          <span>Dataset ({dataset.length} pts — Click row to step)</span>
          <button
            type="button"
            className="ml-btn ml-btn-sm"
            onClick={() => setDataset(MLP_PRESETS[presetKey].data)}
            title="Restore preset points"
          >
            <Trash2 size={12} /> Restore
          </button>
        </div>
        {inputNeurons > 2 && (
          <div style={{ fontSize: '0.73rem', color: 'var(--color-text-muted)', marginBottom: '6px' }}>
            Derived features active: {inputNeurons >= 3 ? 'x₁²' : ''}
            {inputNeurons >= 4 ? ', x₁x₂' : ''} (replacing zero padding).
          </div>
        )}
        <div style={{ maxHeight: '165px', overflowY: 'auto' }}>
          <table className="ml-dataset-table">
            <thead>
              <tr>
                <th>x₁</th>
                <th>x₂</th>
                {inputNeurons >= 3 && <th>x₁²</th>}
                {inputNeurons >= 4 && <th>x₁x₂</th>}
                <th>Target</th>
              </tr>
            </thead>
            <tbody>
              {dataset.map((row, idx) => {
                const exp = expandMLPInputs(row.inputs, inputNeurons);
                const isActiveRow = lastTrace && lastTrace.sampleIndex === idx;
                return (
                  <tr
                    key={idx}
                    className={`ml-dataset-row-btn ${isActiveRow ? 'is-active' : ''}`}
                    onClick={() => runSingleSample(idx)}
                    title="Click to run 1-sample forward & backprop trace on this sample"
                  >
                    <td>{exp[0]}</td>
                    <td>{exp[1]}</td>
                    {inputNeurons >= 3 && <td>{exp[2].toFixed(2)}</td>}
                    {inputNeurons >= 4 && <td>{exp[3].toFixed(2)}</td>}
                    <td>{row.target}</td>
                  </tr>
                );
              })}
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

        {/* Flow Mode Toolbar */}
        <div className="ml-flow-toolbar">
          <div className="ml-pill-group">
            <button
              type="button"
              className={`ml-pill ${flowMode === 'both' ? 'active' : ''}`}
              onClick={() => setFlowMode('both')}
            >
              <ArrowLeftRight size={11} style={{ marginRight: 4, verticalAlign: '-1px' }} />
              Forward + Backward
            </button>
            <button
              type="button"
              className={`ml-pill ${flowMode === 'backward' ? 'active' : ''}`}
              onClick={() => setFlowMode('backward')}
            >
              &larr; Backward Gradient Flow
            </button>
            <button
              type="button"
              className={`ml-pill ${flowMode === 'forward' ? 'active' : ''}`}
              onClick={() => setFlowMode('forward')}
            >
              Forward Activations &rarr;
            </button>
          </div>

          <button
            type="button"
            className={`ml-pill ${showEdgeLabels ? 'active' : ''}`}
            onClick={() => setShowEdgeLabels((v) => !v)}
          >
            Edge Numbers: {showEdgeLabels ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="ml-status-banner">{bannerContent}</div>

        {/* SVG Multi-Layer Network Graph with Backward Gradient Flow */}
        <div className="ml-svg-stage">
          <svg viewBox={`0 0 ${svgW} ${svgH}`} role="img" aria-label="Multi-Layer Perceptron graph">
            <defs>
              <marker
                id="mlp-back-arrow"
                markerWidth="7"
                markerHeight="6"
                refX="6"
                refY="3"
                orient="auto"
              >
                <polygon points="0 0, 7 3, 0 6" fill="#f59e0b" />
              </marker>
            </defs>

            {/* Edges */}
            {net.weights.map((layerW, lIdx) =>
              layerW.map((rowW, toIdx) =>
                rowW.map((wVal, fromIdx) => {
                  const p1 = nodeCoords[lIdx]?.[fromIdx];
                  const p2 = nodeCoords[lIdx + 1]?.[toIdx];
                  if (!p1 || !p2) return null;

                  const isNeuronHighlighted =
                    hoveredNeuron &&
                    ((hoveredNeuron.layer === lIdx && hoveredNeuron.index === fromIdx) ||
                      (hoveredNeuron.layer === lIdx + 1 && hoveredNeuron.index === toIdx));
                  const isEdgeHighlighted =
                    hoveredEdge &&
                    hoveredEdge.lIdx === lIdx &&
                    hoveredEdge.fromIdx === fromIdx &&
                    hoveredEdge.toIdx === toIdx;
                  const isHighlighted = isNeuronHighlighted || isEdgeHighlighted;
                  const dimmed = (hoveredNeuron || hoveredEdge) && !isHighlighted;

                  const midX = (p1.x + p2.x) / 2;
                  const labelT =
                    fromIdx === toIdx ? 0.5 : fromIdx < toIdx ? 0.34 : 0.66;
                  const badgePt = evalCubicBezier(
                    p1,
                    { x: midX, y: p1.y },
                    { x: midX, y: p2.y },
                    p2,
                    labelT
                  );
                  const gradVal = lastTrace?.gradsByWeightLayer?.[lIdx]?.[toIdx]?.[fromIdx] ?? 0;

                  // Forward curve Left -> Right, Backward curve Right -> Left
                  const dForward = `M ${p1.x} ${p1.y} C ${midX} ${p1.y}, ${midX} ${p2.y}, ${p2.x} ${p2.y}`;
                  const dBackward = `M ${p2.x} ${p2.y} C ${midX} ${p2.y}, ${midX} ${p1.y}, ${p1.x} ${p1.y}`;

                  const baseStrokeWidth =
                    flowMode === 'backward'
                      ? Math.min(5, 1.1 + Math.abs(gradVal) * 14)
                      : Math.min(4.2, 0.9 + Math.abs(wVal) * 1.15);

                  const wSeq = getWeightSeqNumber(layerSizes, lIdx, fromIdx, toIdx);
                  const labelText =
                    flowMode === 'backward'
                      ? `∂w${wSeq}=${fmtNum(gradVal, 2)}`
                      : `w${wSeq}=${fmtNum(wVal, 2)}`;
                  const badgeWidth = Math.max(46, labelText.length * 5.5 + 10);

                  return (
                    <g
                      key={`e-${lIdx}-${fromIdx}-${toIdx}`}
                      style={{ cursor: 'pointer' }}
                      onMouseEnter={() => setHoveredEdge({ lIdx, fromIdx, toIdx })}
                      onMouseLeave={() => setHoveredEdge(null)}
                    >
                      {/* Invisible wider hit target for easy hovering */}
                      <path d={dForward} fill="none" stroke="transparent" strokeWidth="10" />

                      {/* Static weight line */}
                      {flowMode !== 'backward' && (
                        <path
                          d={dForward}
                          fill="none"
                          stroke={wVal >= 0 ? '#2563eb' : '#ef4444'}
                          strokeWidth={baseStrokeWidth}
                          strokeOpacity={dimmed ? 0.08 : isHighlighted ? 0.95 : 0.42}
                        />
                      )}

                      {/* Animated backward gradient flow pulse (Right -> Left) */}
                      {showBackward && (
                        <path
                          d={dBackward}
                          className="ml-grad-flow-pulse"
                          fill="none"
                          stroke={gradVal >= 0 ? '#f59e0b' : '#ec4899'}
                          strokeWidth={
                            flowMode === 'backward'
                              ? baseStrokeWidth
                              : isHighlighted
                              ? 2.6
                              : 1.5
                          }
                          strokeOpacity={
                            dimmed
                              ? 0.06
                              : flowMode === 'backward'
                              ? Math.min(0.95, 0.3 + Math.abs(gradVal) * 4)
                              : isHighlighted
                              ? 0.95
                              : 0.55
                          }
                        />
                      )}

                      {(showEdgeLabels || isEdgeHighlighted) && (
                        <g transform={`translate(${badgePt.x}, ${badgePt.y})`}>
                          <rect
                            x={-badgeWidth / 2}
                            y="-8.5"
                            width={badgeWidth}
                            height="16"
                            rx="4"
                            fill={flowMode === 'backward' ? '#92400e' : '#1e293b'}
                            fillOpacity={dimmed ? 0.2 : 0.9}
                          />
                          <text
                            x="0"
                            y="2.5"
                            textAnchor="middle"
                            fill="#ffffff"
                            fontSize="8"
                            fontWeight="700"
                          >
                            {labelText}
                          </text>
                        </g>
                      )}
                    </g>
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
              const bLayerTrace = lastTrace?.deltasByWeightLayer?.[lIdx - 1];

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
                    const deltaVal =
                      lIdx > 0 && bLayerTrace && bLayerTrace[nIdx] !== undefined
                        ? bLayerTrace[nIdx]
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
                        {isInput && (
                          <text
                            x={pos.x - 22}
                            y={pos.y + 4}
                            textAnchor="end"
                            fontSize="10"
                            fontWeight="700"
                            fill="var(--color-text-main)"
                          >
                            {INPUT_FEATURE_META[nIdx]?.label || `x${nIdx + 1}`}
                          </text>
                        )}

                        {isOutput && layerNodes.length > 1 && (
                          <text
                            x={pos.x}
                            y={pos.y - 21}
                            textAnchor="middle"
                            fontSize="9.5"
                            fontWeight="700"
                            fill="var(--color-text-muted)"
                          >
                            y{nIdx + 1} (C{nIdx})
                          </text>
                        )}

                        <circle
                          cx={pos.x}
                          cy={pos.y}
                          r={isHover ? 18 : 15}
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
                          {actVal !== null
                            ? fmtNum(actVal, 2)
                            : isInput
                            ? `x${nIdx + 1}`
                            : isOutput
                            ? `y${nIdx + 1}`
                            : 'h'}
                        </text>

                        {/* Delta badge underneath hidden & output nodes */}
                        {showBackward && deltaVal !== null && (
                          <g transform={`translate(${pos.x}, ${pos.y + 23})`}>
                            <rect
                              x="-23"
                              y="-7"
                              width="46"
                              height="14"
                              rx="4"
                              fill="#fef3c7"
                              stroke="#f59e0b"
                              strokeWidth="0.9"
                            />
                            <text
                              x="0"
                              y="3"
                              textAnchor="middle"
                              fill="#92400e"
                              fontSize="8"
                              fontWeight="700"
                            >
                              δ={fmtNum(deltaVal, 2)}
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })}
                </g>
              );
            })}

            {/* Loss & Backward Error Injection Callout to the right of Output Layer */}
            {lastTrace && nodeCoords[nodeCoords.length - 1]?.[0] && (() => {
              const outNodes = nodeCoords[nodeCoords.length - 1];
              const isMultiOut = lastTrace.outputs.length > 1;
              const boxW = 112;
              const boxH = isMultiOut ? 104 : 84;
              const boxLeftX = svgW - boxW - 8;
              const boxCenterY = (svgH - 14) / 2;
              const boxTopY = boxCenterY - boxH / 2;

              return (
                <g>
                  {outNodes.map((outPos, oIdx) => {
                    const startY =
                      outNodes.length > 1
                        ? boxCenterY + (oIdx === 0 ? -18 : 18)
                        : boxCenterY;
                    const endX = outPos.x + 21;
                    const midArrX = (boxLeftX + endX) / 2;
                    return (
                      <path
                        key={`loss-arr-${oIdx}`}
                        d={`M ${boxLeftX} ${startY} C ${midArrX} ${startY}, ${midArrX} ${outPos.y}, ${endX} ${outPos.y}`}
                        fill="none"
                        stroke="#f59e0b"
                        strokeWidth="2.1"
                        strokeDasharray="4 3"
                        markerEnd="url(#mlp-back-arrow)"
                      />
                    );
                  })}

                  <g transform={`translate(${boxLeftX}, ${boxTopY})`}>
                    <rect
                      x="0"
                      y="0"
                      width={boxW}
                      height={boxH}
                      rx="7"
                      fill="var(--color-surface)"
                      stroke="#f59e0b"
                      strokeWidth="1.5"
                    />
                    <text
                      x={boxW / 2}
                      y="16"
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="700"
                      fill="#b45309"
                    >
                      ← Loss Gradient
                    </text>

                    {!isMultiOut ? (
                      <>
                        <text
                          x={boxW / 2}
                          y="33"
                          textAnchor="middle"
                          fontSize="9"
                          fill="var(--color-text-main)"
                        >
                          Target t = {lastTrace.targets[0]}
                        </text>
                        <text
                          x={boxW / 2}
                          y="48"
                          textAnchor="middle"
                          fontSize="9"
                          fill="var(--color-text-main)"
                        >
                          Out y₁ = {fmtNum(lastTrace.outputs[0], 3)}
                        </text>
                        <text
                          x={boxW / 2}
                          y="63"
                          textAnchor="middle"
                          fontSize="9"
                          fontWeight="700"
                          fill="#ef4444"
                        >
                          E = {fmtNum(lastTrace.loss, 4)}
                        </text>
                        <text
                          x={boxW / 2}
                          y="77"
                          textAnchor="middle"
                          fontSize="8.5"
                          fill="var(--color-text-muted)"
                        >
                          ∂E/∂y₁ = {fmtNum(lastTrace.outputs[0] - lastTrace.targets[0], 3)}
                        </text>
                      </>
                    ) : (
                      <>
                        <text
                          x={boxW / 2}
                          y="32"
                          textAnchor="middle"
                          fontSize="8.5"
                          fill="var(--color-text-main)"
                        >
                          One-hot t = [{lastTrace.targets.join(', ')}]
                        </text>
                        <text
                          x={boxW / 2}
                          y="46"
                          textAnchor="middle"
                          fontSize="8.5"
                          fill="var(--color-text-main)"
                        >
                          y = [{lastTrace.outputs.map((v) => fmtNum(v, 2)).join(', ')}]
                        </text>
                        <text
                          x={boxW / 2}
                          y="61"
                          textAnchor="middle"
                          fontSize="9"
                          fontWeight="700"
                          fill="#ef4444"
                        >
                          E = {fmtNum(lastTrace.loss, 4)}
                        </text>
                        <text
                          x={boxW / 2}
                          y="77"
                          textAnchor="middle"
                          fontSize="8.3"
                          fill="var(--color-text-muted)"
                        >
                          ∂E/∂y₁ = {fmtNum(lastTrace.outputs[0] - lastTrace.targets[0], 3)}
                        </text>
                        <text
                          x={boxW / 2}
                          y="92"
                          textAnchor="middle"
                          fontSize="8.3"
                          fill="var(--color-text-muted)"
                        >
                          ∂E/∂y₂ = {fmtNum(lastTrace.outputs[1] - lastTrace.targets[1], 3)}
                        </text>
                      </>
                    )}
                  </g>
                </g>
              );
            })()}
          </svg>
        </div>

        {/* Sub-view Switcher */}
        <div className="ml-view-tabs">
          <button
            type="button"
            className={`ml-pill ${activeTab === 'steps' ? 'active' : ''}`}
            onClick={() => setActiveTab('steps')}
          >
            Backprop Calculations (Every Weight &amp; Bias)
          </button>
          <button
            type="button"
            className={`ml-pill ${activeTab === 'boundary' ? 'active' : ''}`}
            onClick={() => setActiveTab('boundary')}
          >
            Decision Boundary &amp; Loss Curve
          </button>
          <button
            type="button"
            className={`ml-pill ${activeTab === 'activation' ? 'active' : ''}`}
            onClick={() => setActiveTab('activation')}
          >
            Hidden Activation Function
          </button>
        </div>

        {activeTab === 'steps' && (
          <div>
            {lastTrace && lastTrace.backwardLayers ? (
              <>
                <div className="ml-bp-summary-bar">
                  <div>
                    <strong>Sample #{lastTrace.sampleIndex + 1}:</strong>{' '}
                    <span className="ml-mono">
                      [{lastTrace.expandedInputs.map((v) => v.toFixed(2)).join(', ')}]
                    </span>{' '}
                    &rarr;{' '}
                    {lastTrace.outputs.length > 1 ? (
                      <>
                        Class <strong>{lastTrace.target}</strong> (one-hot{' '}
                        <span className="ml-mono">[{lastTrace.targets.join(', ')}]</span>) |
                        Outputs y ={' '}
                        <strong className="ml-mono">
                          [{lastTrace.outputs.map((v) => fmtNum(v, 3)).join(', ')}]
                        </strong>
                      </>
                    ) : (
                      <>
                        Target <strong>{lastTrace.target}</strong> | Output y ={' '}
                        <strong>{fmtNum(lastTrace.output, 4)}</strong>
                      </>
                    )}{' '}
                    | Loss E = <strong>{fmtNum(lastTrace.loss, 5)}</strong> | LR α ={' '}
                    <strong>{lastTrace.learningRate}</strong>
                  </div>
                </div>

                {/* Backward Layer Filter Pills */}
                <div className="ml-pill-group" style={{ marginBottom: '12px' }}>
                  <button
                    type="button"
                    className={`ml-pill ${selectedBpLayer === 'all' ? 'active' : ''}`}
                    onClick={() => setSelectedBpLayer('all')}
                  >
                    All Layers (Output &rarr; Hidden 1)
                  </button>
                  {lastTrace.backwardLayers.map((bLayer) => (
                    <button
                      key={bLayer.weightLayerIdx}
                      type="button"
                      className={`ml-pill ${
                        String(selectedBpLayer) === String(bLayer.weightLayerIdx) ? 'active' : ''
                      }`}
                      onClick={() => setSelectedBpLayer(String(bLayer.weightLayerIdx))}
                    >
                      &larr; {bLayer.layerLabel}
                    </button>
                  ))}
                </div>

                {/* Per-Layer Backward Tables (Output -> Hidden 1) */}
                {filteredBackwardLayers.map((bLayer) => (
                  <div key={bLayer.weightLayerIdx} className="ml-bp-layer-card">
                    <div className="ml-bp-layer-header">
                      <span className="ml-bp-layer-title">
                        {bLayer.layerLabel} Gradients &amp; Parameter Updates (from{' '}
                        {bLayer.fromLayerLabel})
                      </span>
                      <span className="ml-bp-step-badge">
                        &larr; Backward Step {bLayer.backwardStepNumber}
                      </span>
                    </div>

                    {/* 1. Neuron Deltas & Bias Updates */}
                    <div className="ml-bp-sublabel">
                      1. Local Neuron Gradients (&delta; = &part;E/&part;a &times; f&apos;(z)) &amp; Bias Updates (b_new = b_old &minus; &alpha;&middot;&delta;)
                    </div>
                    <div className="ml-bp-table-scroll">
                      <table className="ml-bp-table">
                        <thead>
                          <tr>
                            <th>Neuron</th>
                            <th>&part;E/&part;a (Downstream Error Sum)</th>
                            <th>f&apos;(z)</th>
                            <th>&delta; = &part;E/&part;z</th>
                            <th>Bias Update (b_old &minus; &alpha;&middot;&delta; = b_new)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {bLayer.neuronGradients.map((ng) => (
                            <tr key={ng.neuronLabel}>
                              <td>
                                <strong>{ng.neuronLabel}</strong>
                                <div className="ml-mono" style={{ color: 'var(--color-text-muted)' }}>
                                  a={fmtNum(ng.a, 3)}
                                </div>
                              </td>
                              <td className="ml-mono">{ng.dE_daExpr}</td>
                              <td className="ml-mono">{fmtNum(ng.da_dz, 4)}</td>
                              <td>
                                <span className="ml-delta-badge">{fmtNum(ng.delta, 4)}</span>
                              </td>
                              <td className="ml-mono">
                                {fmtNum(ng.oldBias, 4)} &minus; ({lastTrace.learningRate} &times;{' '}
                                {fmtNum(ng.delta, 4)}) = <strong>{fmtNum(ng.newBias, 4)}</strong>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* 2. Every Weight Update in this Layer */}
                    <div className="ml-bp-sublabel">
                      2. Every Weight Update in {bLayer.layerLabel} ({bLayer.weightUpdates.length}{' '}
                      weights: w_new = w_old &minus; &alpha;&middot;&part;E/&part;w)
                    </div>
                    <div className="ml-bp-table-scroll">
                      <table className="ml-bp-table">
                        <thead>
                          <tr>
                            <th>Weight</th>
                            <th>Prev a</th>
                            <th>Gradient &part;E/&part;w = &delta; &times; a</th>
                            <th>&Delta;w = &minus;&alpha;&middot;&part;E/&part;w</th>
                            <th>Updated Weight (w_old + &Delta;w = w_new)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {bLayer.weightUpdates.map((wu) => (
                            <tr key={`${wu.fromIdx}-${wu.toIdx}`}>
                              <td className="ml-mono">
                                <strong>{wu.weightName}</strong>{' '}
                                <span style={{ color: 'var(--color-text-muted)', fontSize: '0.88em' }}>
                                  ({wu.fromLabel} &rarr; {wu.toLabel})
                                </span>
                              </td>
                              <td className="ml-mono">{fmtNum(wu.prevA, 3)}</td>
                              <td className="ml-mono">
                                {fmtNum(wu.delta, 4)} &times; {fmtNum(wu.prevA, 3)} ={' '}
                                <strong>{fmtNum(wu.grad, 4)}</strong>
                              </td>
                              <td
                                className={`ml-mono ${
                                  wu.deltaW >= 0 ? 'ml-grad-pos' : 'ml-grad-neg'
                                }`}
                              >
                                {fmtSigned(wu.deltaW, 4)}
                              </td>
                              <td className="ml-mono">
                                {fmtNum(wu.oldW, 4)} + ({fmtSigned(wu.deltaW, 4)}) ={' '}
                                <strong>{fmtNum(wu.newW, 4)}</strong>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </>
            ) : null}

            <div className="ml-sub-heading">Recent Epoch &amp; Sample History</div>
            <div className="ml-steps-log" style={{ maxHeight: '180px' }}>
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
          </div>
        )}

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
                  <line
                    x1="34"
                    y1="16"
                    x2="34"
                    y2="174"
                    stroke="var(--color-border)"
                    strokeWidth="1.5"
                  />
                  <line
                    x1="34"
                    y1="174"
                    x2="306"
                    y2="174"
                    stroke="var(--color-border)"
                    strokeWidth="1.5"
                  />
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
                  <text
                    x="170"
                    y="192"
                    textAnchor="middle"
                    fontSize="10"
                    fill="var(--color-text-muted)"
                  >
                    Training Progress (Current Epoch: {epoch})
                  </text>
                </svg>
              </div>
            </div>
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
