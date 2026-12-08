import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  StepBack,
  StepForward,
  FastForward
} from 'lucide-react';
import HeatmapCanvas from './shared/HeatmapCanvas';

const KERNEL_PRESETS_3 = {
  edge: [
    [-1, -1, -1],
    [-1, 8, -1],
    [-1, -1, -1]
  ],
  sobelX: [
    [-1, 0, 1],
    [-2, 0, 2],
    [-1, 0, 1]
  ],
  sobelY: [
    [-1, -2, -1],
    [0, 0, 0],
    [1, 2, 1]
  ],
  sharpen: [
    [0, -1, 0],
    [-1, 5, -1],
    [0, -1, 0]
  ],
  blur: [
    [0.11, 0.11, 0.11],
    [0.11, 0.11, 0.11],
    [0.11, 0.11, 0.11]
  ],
  gaussian: [
    [0.06, 0.12, 0.06],
    [0.12, 0.25, 0.12],
    [0.06, 0.12, 0.06]
  ]
};

function makeKernelPreset(type, kSize) {
  if (type === 'random') {
    return Array.from({ length: kSize }, () =>
      Array.from({ length: kSize }, () => Number((Math.random() * 2 - 1).toFixed(2)))
    );
  }
  if (kSize === 3 && KERNEL_PRESETS_3[type]) {
    return KERNEL_PRESETS_3[type].map((r) => [...r]);
  }
  // Generate 5x5 variants
  const center = Math.floor(kSize / 2);
  const mat = Array.from({ length: kSize }, () => Array(kSize).fill(0));
  if (type === 'edge') {
    for (let r = 0; r < kSize; r++) {
      for (let c = 0; c < kSize; c++) {
        mat[r][c] = r === center && c === center ? kSize * kSize - 1 : -1;
      }
    }
  } else if (type === 'sobelX') {
    for (let r = 0; r < kSize; r++) {
      for (let c = 0; c < kSize; c++) {
        mat[r][c] = c < center ? -1 : c > center ? 1 : 0;
      }
    }
  } else if (type === 'sobelY') {
    for (let r = 0; r < kSize; r++) {
      for (let c = 0; c < kSize; c++) {
        mat[r][c] = r < center ? -1 : r > center ? 1 : 0;
      }
    }
  } else if (type === 'sharpen') {
    for (let r = 0; r < kSize; r++) {
      for (let c = 0; c < kSize; c++) {
        const d = Math.abs(r - center) + Math.abs(c - center);
        mat[r][c] = d === 0 ? 5 : d === 1 ? -1 : 0;
      }
    }
  } else if (type === 'gaussian') {
    const g = [1, 4, 6, 4, 1];
    for (let r = 0; r < kSize; r++) {
      for (let c = 0; c < kSize; c++) {
        mat[r][c] = Number(((g[r] * g[c]) / 256).toFixed(3));
      }
    }
  } else {
    const val = Number((1 / (kSize * kSize)).toFixed(2));
    for (let r = 0; r < kSize; r++) for (let c = 0; c < kSize; c++) mat[r][c] = val;
  }
  return mat;
}

function makeInputPattern(kind, size) {
  const grid = Array.from({ length: size }, () => Array(size).fill(0));
  for (let i = 0; i < size; i++) {
    for (let j = 0; j < size; j++) {
      if (kind === 'digit7') {
        if (i === 1 || (i >= 1 && i < size - 1 && j === size - 2 - Math.floor(i * 0.45))) {
          grid[i][j] = 1;
        }
      } else if (kind === 'cross') {
        if (i === j || i === size - 1 - j) grid[i][j] = 1;
      } else if (kind === 'square') {
        if (
          (i === 1 || i === size - 2) && j >= 1 && j <= size - 2 ||
          (j === 1 || j === size - 2) && i >= 1 && i <= size - 2
        ) {
          grid[i][j] = 1;
        }
      } else if (kind === 'stripes') {
        grid[i][j] = j % 2 === 0 ? 1 : 0;
      } else if (kind === 'random') {
        grid[i][j] = Math.random() > 0.55 ? 1 : 0;
      }
    }
  }
  return grid;
}

export default function ConvolutionLab() {
  const [inputSize, setInputSize] = useState(8);
  const [kernelSize, setKernelSize] = useState(3);
  const [stride, setStride] = useState(1);
  const [paddingMode, setPaddingMode] = useState('valid'); // 'valid' | 'same'
  const [filterPreset, setFilterPreset] = useState('edge');
  const [kernel, setKernel] = useState(() => makeKernelPreset('edge', 3));
  const [inputGrid, setInputGrid] = useState(() => makeInputPattern('digit7', 8));

  const [speed, setSpeed] = useState(5);
  const [showRelu, setShowRelu] = useState(true);
  const [showPool, setShowPool] = useState(true);
  const [poolType, setPoolType] = useState('max');
  const [activeTab, setActiveTab] = useState('animation'); // 'animation' | 'steps' | 'summary'

  const [isDrawing, setIsDrawing] = useState(false);
  const [drawValue, setDrawValue] = useState(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [stepIdx, setStepIdx] = useState(-1); // -1 means before step 0; 0..totalSteps-1 active/computed

  useEffect(() => {
    const stop = () => setIsDrawing(false);
    window.addEventListener('mouseup', stop);
    return () => window.removeEventListener('mouseup', stop);
  }, []);

  const pad = paddingMode === 'same' ? Math.floor(kernelSize / 2) : 0;

  const paddedInput = useMemo(() => {
    if (pad === 0) return inputGrid;
    const total = inputSize + 2 * pad;
    const out = Array.from({ length: total }, () => Array(total).fill(0));
    for (let r = 0; r < inputSize; r++) {
      for (let c = 0; c < inputSize; c++) {
        out[r + pad][c + pad] = inputGrid[r][c];
      }
    }
    return out;
  }, [inputGrid, inputSize, pad]);

  const outputSize = useMemo(() => {
    const effSize = inputSize + 2 * pad;
    return Math.max(1, Math.floor((effSize - kernelSize) / stride) + 1);
  }, [inputSize, pad, kernelSize, stride]);

  const totalSteps = outputSize * outputSize;

  // Full convolution result & step details
  const { fullFeatureMap, stepEquations } = useMemo(() => {
    const map = Array.from({ length: outputSize }, () => Array(outputSize).fill(0));
    const eqs = [];
    for (let or = 0; or < outputSize; or++) {
      for (let oc = 0; oc < outputSize; oc++) {
        let sum = 0;
        const terms = [];
        const startR = or * stride;
        const startC = oc * stride;
        for (let kr = 0; kr < kernelSize; kr++) {
          for (let kc = 0; kc < kernelSize; kc++) {
            const iv = paddedInput[startR + kr]?.[startC + kc] ?? 0;
            const kv = Number(kernel[kr]?.[kc]) || 0;
            sum += iv * kv;
            if (iv !== 0 || terms.length < 4) {
              terms.push(`(${iv}×${kv.toFixed(1)})`);
            }
          }
        }
        const rounded = Number(sum.toFixed(2));
        map[or][oc] = rounded;
        eqs.push({
          row: or,
          col: oc,
          startR,
          startC,
          value: rounded,
          equation: `${terms.slice(0, 6).join(' + ')}${terms.length > 6 ? ' + ...' : ''} = ${rounded.toFixed(2)}`
        });
      }
    }
    return { fullFeatureMap: map, stepEquations: eqs };
  }, [paddedInput, kernel, kernelSize, stride, outputSize]);

  // Animated partial feature map up to stepIdx
  const visibleFeatureMap = useMemo(() => {
    return fullFeatureMap.map((rowArr, r) =>
      rowArr.map((val, c) => {
        const flat = r * outputSize + c;
        return flat <= stepIdx ? val : 0;
      })
    );
  }, [fullFeatureMap, outputSize, stepIdx]);

  const reluMap = useMemo(() => {
    return visibleFeatureMap.map((rowArr) => rowArr.map((v) => Math.max(0, v)));
  }, [visibleFeatureMap]);

  const poolMap = useMemo(() => {
    const pSize = 2;
    const pOut = Math.max(1, Math.floor(outputSize / pSize));
    const res = Array.from({ length: pOut }, () => Array(pOut).fill(0));
    const src = showRelu ? reluMap : visibleFeatureMap;
    for (let r = 0; r < pOut; r++) {
      for (let c = 0; c < pOut; c++) {
        const vals = [];
        for (let pr = 0; pr < pSize; pr++) {
          for (let pc = 0; pc < pSize; pc++) {
            if (src[r * pSize + pr]?.[c * pSize + pc] !== undefined) {
              vals.push(src[r * pSize + pr][c * pSize + pc]);
            }
          }
        }
        if (vals.length > 0) {
          res[r][c] =
            poolType === 'max'
              ? Number(Math.max(...vals).toFixed(2))
              : Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2));
        }
      }
    }
    return res;
  }, [reluMap, visibleFeatureMap, showRelu, outputSize, poolType]);

  // Playback timer
  useEffect(() => {
    if (!isPlaying) return undefined;
    const delay = Math.max(80, 750 - speed * 65);
    const id = setInterval(() => {
      setStepIdx((prev) => {
        if (prev + 1 >= totalSteps) {
          setIsPlaying(false);
          return totalSteps - 1;
        }
        return prev + 1;
      });
    }, delay);
    return () => clearInterval(id);
  }, [isPlaying, speed, totalSteps]);

  const handleSizeChange = (newSize) => {
    setIsPlaying(false);
    setInputSize(newSize);
    setInputGrid(makeInputPattern('digit7', newSize));
    setStepIdx(-1);
  };

  const handleKernelSizeChange = (newK) => {
    setIsPlaying(false);
    setKernelSize(newK);
    setKernel(makeKernelPreset(filterPreset, newK));
    setStepIdx(-1);
  };

  const handleFilterChange = (preset) => {
    setIsPlaying(false);
    setFilterPreset(preset);
    setKernel(makeKernelPreset(preset, kernelSize));
    setStepIdx(-1);
  };

  const handleKernelCellEdit = (r, c, rawVal) => {
    const num = parseFloat(rawVal);
    setFilterPreset('custom');
    setKernel((prev) =>
      prev.map((rowArr, ri) =>
        rowArr.map((v, ci) => (ri === r && ci === c ? (Number.isNaN(num) ? 0 : num) : v))
      )
    );
  };

  const currentStepInfo = stepIdx >= 0 && stepIdx < stepEquations.length ? stepEquations[stepIdx] : null;
  const activeOutCell = currentStepInfo
    ? { row: currentStepInfo.row, col: currentStepInfo.col }
    : null;
  const highlightRect = currentStepInfo
    ? { row: currentStepInfo.startR, col: currentStepInfo.startC, size: kernelSize }
    : null;

  const progressPct = stepIdx < 0 ? 0 : Math.min(100, ((stepIdx + 1) / totalSteps) * 100);
  const inputCellSize = paddedInput.length >= 12 ? 22 : paddedInput.length >= 9 ? 25 : 29;
  const outCellSize = outputSize >= 9 ? 24 : 30;

  return (
    <div className="ml-lab-grid">
      {/* Left Config & Input Drawing Panel */}
      <div className="ml-lab-panel">
        <h3 className="ml-panel-title">Convolution Parameters</h3>

        <div className="ml-controls-2col">
          <div className="ml-field">
            <label>Input Size</label>
            <select
              className="ml-select"
              value={inputSize}
              onChange={(e) => handleSizeChange(parseInt(e.target.value, 10))}
            >
              <option value={6}>6×6</option>
              <option value={8}>8×8</option>
              <option value={10}>10×10</option>
            </select>
          </div>
          <div className="ml-field">
            <label>Kernel Size</label>
            <select
              className="ml-select"
              value={kernelSize}
              onChange={(e) => handleKernelSizeChange(parseInt(e.target.value, 10))}
            >
              <option value={3}>3×3</option>
              <option value={5}>5×5</option>
            </select>
          </div>
          <div className="ml-field">
            <label>Stride</label>
            <select
              className="ml-select"
              value={stride}
              onChange={(e) => {
                setIsPlaying(false);
                setStride(parseInt(e.target.value, 10));
                setStepIdx(-1);
              }}
            >
              <option value={1}>1</option>
              <option value={2}>2</option>
            </select>
          </div>
          <div className="ml-field">
            <label>Padding</label>
            <select
              className="ml-select"
              value={paddingMode}
              onChange={(e) => {
                setIsPlaying(false);
                setPaddingMode(e.target.value);
                setStepIdx(-1);
              }}
            >
              <option value="valid">Valid (0)</option>
              <option value="same">Same (+{Math.floor(kernelSize / 2)})</option>
            </select>
          </div>
        </div>

        <div className="ml-controls-2col">
          <div className="ml-field">
            <label>Filter Preset</label>
            <select
              className="ml-select"
              value={filterPreset}
              onChange={(e) => handleFilterChange(e.target.value)}
            >
              <option value="edge">Edge Detection</option>
              <option value="sobelX">Sobel X (Vertical)</option>
              <option value="sobelY">Sobel Y (Horizontal)</option>
              <option value="sharpen">Sharpen</option>
              <option value="blur">Box Blur</option>
              <option value="gaussian">Gaussian Blur</option>
              <option value="random">Random Kernel</option>
              <option value="custom">Custom Edited</option>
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

        <div className="ml-pill-group" style={{ marginBottom: '10px' }}>
          <button
            type="button"
            className={`ml-pill ${showRelu ? 'active' : ''}`}
            onClick={() => setShowRelu((v) => !v)}
          >
            ReLU Stage: {showRelu ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            className={`ml-pill ${showPool ? 'active' : ''}`}
            onClick={() => setShowPool((v) => !v)}
          >
            2×2 {poolType === 'max' ? 'Max' : 'Avg'} Pool: {showPool ? 'ON' : 'OFF'}
          </button>
          {showPool && (
            <button
              type="button"
              className="ml-pill"
              onClick={() => setPoolType((t) => (t === 'max' ? 'avg' : 'max'))}
            >
              Switch to {poolType === 'max' ? 'Avg' : 'Max'}
            </button>
          )}
        </div>

        <div className="ml-sub-heading">Interactive Input Image (Click/Drag)</div>
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '8px' }}>
          <div
            className="ml-draw-grid"
            style={{ gridTemplateColumns: `repeat(${inputSize}, 1fr)` }}
          >
            {inputGrid.map((rowArr, r) =>
              rowArr.map((val, c) => (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  className={`ml-draw-cell ${val === 1 ? 'is-on' : ''}`}
                  style={{
                    width: inputSize >= 10 ? '24px' : '28px',
                    height: inputSize >= 10 ? '24px' : '28px',
                    fontSize: '10px'
                  }}
                  onMouseDown={() => {
                    const nextVal = val === 1 ? 0 : 1;
                    setIsDrawing(true);
                    setDrawValue(nextVal);
                    setInputGrid((prev) =>
                      prev.map((ra, ri) =>
                        ra.map((v, ci) => (ri === r && ci === c ? nextVal : v))
                      )
                    );
                  }}
                  onMouseEnter={() => {
                    if (!isDrawing) return;
                    setInputGrid((prev) =>
                      prev.map((ra, ri) =>
                        ra.map((v, ci) => (ri === r && ci === c ? drawValue : v))
                      )
                    );
                  }}
                >
                  {val}
                </button>
              ))
            )}
          </div>
        </div>

        <div className="ml-pill-group" style={{ justifyContent: 'center' }}>
          {[
            { k: 'digit7', l: 'Digit 7' },
            { k: 'cross', l: 'Cross' },
            { k: 'square', l: 'Square' },
            { k: 'stripes', l: 'Stripes' },
            { k: 'random', l: 'Random' },
            { k: 'clear', l: 'Clear' }
          ].map((p) => (
            <button
              key={p.k}
              type="button"
              className="ml-pill"
              onClick={() => {
                setIsPlaying(false);
                setInputGrid(makeInputPattern(p.k, inputSize));
                setStepIdx(-1);
              }}
            >
              {p.l}
            </button>
          ))}
        </div>

        <div className="ml-btn-row">
          <button
            type="button"
            className="ml-btn ml-btn-primary"
            onClick={() => {
              if (stepIdx >= totalSteps - 1) setStepIdx(-1);
              setIsPlaying((p) => !p);
            }}
          >
            {isPlaying ? <Pause size={14} /> : <Play size={14} />}
            {isPlaying ? 'Pause' : 'Animate'}
          </button>
          <button
            type="button"
            className="ml-btn"
            onClick={() => {
              setIsPlaying(false);
              setStepIdx((s) => Math.max(-1, s - 1));
            }}
          >
            <StepBack size={14} />
          </button>
          <button
            type="button"
            className="ml-btn"
            onClick={() => {
              setIsPlaying(false);
              setStepIdx((s) => Math.min(totalSteps - 1, s + 1));
            }}
          >
            <StepForward size={14} />
          </button>
          <button
            type="button"
            className="ml-btn ml-btn-success"
            onClick={() => {
              setIsPlaying(false);
              setStepIdx(totalSteps - 1);
            }}
          >
            <FastForward size={14} /> Complete
          </button>
          <button
            type="button"
            className="ml-btn"
            onClick={() => {
              setIsPlaying(false);
              setStepIdx(-1);
            }}
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </div>

      {/* Right Visualization Stage */}
      <div className="ml-lab-panel">
        <div className="ml-stats-strip">
          <span className="ml-stat-chip">
            Input{pad > 0 ? ' (Padded)' : ''}:{' '}
            <strong>
              {paddedInput.length}×{paddedInput.length}
            </strong>
          </span>
          <span className="ml-stat-chip">
            Output Shape:{' '}
            <strong>
              {outputSize}×{outputSize}
            </strong>
          </span>
          <span className="ml-stat-chip">
            Operations:{' '}
            <strong>
              {Math.max(0, stepIdx + 1)} / {totalSteps}
            </strong>
          </span>
        </div>

        <div className="ml-progress-track">
          <div className="ml-progress-fill" style={{ width: `${progressPct}%` }} />
        </div>

        <div className="ml-view-tabs">
          <button
            type="button"
            className={`ml-pill ${activeTab === 'animation' ? 'active' : ''}`}
            onClick={() => setActiveTab('animation')}
          >
            Live Convolution Stage
          </button>
          <button
            type="button"
            className={`ml-pill ${activeTab === 'steps' ? 'active' : ''}`}
            onClick={() => setActiveTab('steps')}
          >
            Step-by-Step Math ({Math.max(0, stepIdx + 1)})
          </button>
        </div>

        {activeTab === 'animation' ? (
          <>
            <div className="ml-conv-stage">
              <div className="ml-conv-block">
                <span className="ml-conv-block-label">
                  Input {pad > 0 ? `(Padded +${pad})` : ''}
                </span>
                <HeatmapCanvas
                  data={paddedInput}
                  mode="input"
                  cellSize={inputCellSize}
                  showValues={paddedInput.length <= 10}
                  highlightRect={highlightRect}
                />
              </div>

              <span className="ml-conv-op">*</span>

              <div className="ml-conv-block">
                <span className="ml-conv-block-label">Editable Kernel ({kernelSize}×{kernelSize})</span>
                <div
                  className="ml-kernel-edit-grid"
                  style={{ gridTemplateColumns: `repeat(${kernelSize}, 1fr)` }}
                >
                  {kernel.map((rowArr, r) =>
                    rowArr.map((kVal, c) => (
                      <input
                        key={`${r}-${c}`}
                        type="number"
                        step="0.1"
                        className="ml-kernel-input"
                        style={{
                          backgroundColor:
                            kVal > 0
                              ? 'rgba(37, 99, 235, 0.14)'
                              : kVal < 0
                              ? 'rgba(239, 68, 68, 0.14)'
                              : 'var(--color-surface)',
                          color: 'var(--color-text-main)'
                        }}
                        value={kVal}
                        onChange={(e) => handleKernelCellEdit(r, c, e.target.value)}
                      />
                    ))
                  )}
                </div>
              </div>

              <span className="ml-conv-op">=</span>

              <div className="ml-conv-block">
                <span className="ml-conv-block-label">Feature Map (Click Cell)</span>
                <HeatmapCanvas
                  data={visibleFeatureMap}
                  mode="diverging"
                  cellSize={outCellSize}
                  showValues={outputSize <= 8}
                  activeCell={activeOutCell}
                  onClickCell={({ row, col }) => {
                    setIsPlaying(false);
                    setStepIdx(row * outputSize + col);
                  }}
                />
              </div>

              {showRelu && (
                <>
                  <span className="ml-conv-op">&rarr;</span>
                  <div className="ml-conv-block">
                    <span className="ml-conv-block-label">ReLU</span>
                    <HeatmapCanvas
                      data={reluMap}
                      mode="relu"
                      cellSize={Math.max(18, outCellSize - 4)}
                      showValues={outputSize <= 6}
                    />
                  </div>
                </>
              )}

              {showPool && (
                <>
                  <span className="ml-conv-op">&rarr;</span>
                  <div className="ml-conv-block">
                    <span className="ml-conv-block-label">
                      2×2 {poolType === 'max' ? 'Max' : 'Avg'} Pool
                    </span>
                    <HeatmapCanvas
                      data={poolMap}
                      mode="pool"
                      cellSize={Math.max(22, outCellSize - 2)}
                      showValues={poolMap.length <= 5}
                    />
                  </div>
                </>
              )}
            </div>

            <div className="ml-equation-box">
              {currentStepInfo ? (
                <span>
                  <strong>
                    Position [{currentStepInfo.row}, {currentStepInfo.col}]
                  </strong>{' '}
                  (Patch rows {currentStepInfo.startR}..{currentStepInfo.startR + kernelSize - 1},
                  cols {currentStepInfo.startC}..{currentStepInfo.startC + kernelSize - 1}):{' '}
                  {currentStepInfo.equation}
                </span>
              ) : (
                <span>
                  Click <strong>Animate</strong>, <strong>Complete</strong>, or click any cell inside
                  the Feature Map to inspect exact element-wise kernel multiplication.
                </span>
              )}
            </div>
          </>
        ) : (
          <div className="ml-steps-log">
            {stepIdx < 0 ? (
              <div className="ml-step-item">
                No convolution steps executed yet. Press Animate, Step Forward, or Complete.
              </div>
            ) : (
              stepEquations
                .slice(0, stepIdx + 1)
                .slice(-30)
                .reverse()
                .map((eq, idx) => (
                  <div key={`${eq.row}-${eq.col}-${idx}`} className="ml-step-item is-update">
                    <div style={{ fontWeight: 700 }}>
                      Output [{eq.row}, {eq.col}] = {eq.value.toFixed(2)}
                    </div>
                    <div className="ml-mono" style={{ color: 'var(--color-text-muted)' }}>
                      {eq.equation}
                    </div>
                  </div>
                ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
