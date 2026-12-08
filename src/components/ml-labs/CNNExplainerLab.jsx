import React, { useState, useEffect, useMemo, useRef, useLayoutEffect } from 'react';
import { Play, RotateCcw, Sparkles, Sliders, X } from 'lucide-react';
import HeatmapCanvas from './shared/HeatmapCanvas';
import {
  makeCNNInputPattern,
  createCNNNetwork,
  runCNNForward,
  countCNNParameters,
  stepCNNWeights
} from './shared/cnnEngine';

export default function CNNExplainerLab() {
  const [inputSize, setInputSize] = useState(12);
  const [convLayers, setConvLayers] = useState(2);
  const [convFilters, setConvFilters] = useState(4);
  const [kernelSize, setKernelSize] = useState(3);
  const [poolingType, setPoolingType] = useState('max');
  const [poolSize, setPoolSize] = useState(2);
  const [denseNeurons, setDenseNeurons] = useState(16);
  const [learningRate, setLearningRate] = useState(0.05);
  const [taskType, setTaskType] = useState('digit');

  const [inputGrid, setInputGrid] = useState(() => makeCNNInputPattern('digit7', 12));
  const [isDrawing, setIsDrawing] = useState(false);
  const [drawVal, setDrawVal] = useState(1);

  const config = useMemo(
    () => ({
      inputSize,
      convLayers,
      convFilters,
      kernelSize,
      poolingType,
      poolSize,
      denseNeurons,
      taskType
    }),
    [inputSize, convLayers, convFilters, kernelSize, poolingType, poolSize, denseNeurons, taskType]
  );

  const [network, setNetwork] = useState(() => createCNNNetwork(config));
  const [weightUpdates, setWeightUpdates] = useState(0);

  // Interactive selection & hover states (CNN Explainer UX)
  const [hoveredNode, setHoveredNode] = useState(null); // e.g. "conv-0-1"
  const [selectedNode, setSelectedNode] = useState({ type: 'conv', layer: 0, filter: 0 });
  const [inspectChannel, setInspectChannel] = useState(0);
  const [inspectCell, setInspectCell] = useState({ row: 2, col: 2 });
  const [bottomTab, setBottomTab] = useState('inspector'); // 'inspector' | 'math' | 'filters'

  // Forward pass column pulse animation
  const [pulseCol, setPulseCol] = useState(-1);
  const [isAnimating, setIsAnimating] = useState(false);

  // SVG connection overlay refs & computed edges
  const canvasRef = useRef(null);
  const [svgDims, setSvgDims] = useState({ w: 0, h: 0 });
  const [edges, setEdges] = useState([]);

  useEffect(() => {
    const stop = () => setIsDrawing(false);
    window.addEventListener('mouseup', stop);
    return () => window.removeEventListener('mouseup', stop);
  }, []);

  // Reinitialize network whenever architecture config changes
  useEffect(() => {
    setNetwork(createCNNNetwork(config));
    setSelectedNode({ type: 'conv', layer: 0, filter: 0 });
    setInspectChannel(0);
    setWeightUpdates(0);
  }, [config]);

  const forward = useMemo(() => runCNNForward(network, inputGrid), [network, inputGrid]);
  const stats = useMemo(() => countCNNParameters(network), [network]);

  // Animate forward-pass pulse across columns
  useEffect(() => {
    if (!isAnimating) return undefined;
    const totalCols = convLayers * 3 + 3; // Input + (Conv,ReLU,Pool)*L + Dense + Softmax
    const id = setInterval(() => {
      setPulseCol((prev) => {
        if (prev + 1 >= totalCols) {
          setIsAnimating(false);
          return -1;
        }
        return prev + 1;
      });
    }, 280);
    return () => clearInterval(id);
  }, [isAnimating, convLayers]);

  // Compute SVG Bezier connectors between column nodes
  const computeEdges = () => {
    const root = canvasRef.current;
    if (!root) return;
    const rootRect = root.getBoundingClientRect();
    setSvgDims({ w: root.scrollWidth, h: root.scrollHeight });

    const getPos = (nodeId) => {
      const el = root.querySelector(`[data-node-id="${nodeId}"]`);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        leftX: r.left - rootRect.left,
        rightX: r.right - rootRect.left,
        midY: r.top - rootRect.top + r.height / 2
      };
    };

    const nextEdges = [];

    for (let l = 0; l < convLayers; l++) {
      // Previous stage -> Conv l
      for (let f = 0; f < convFilters; f++) {
        const targetId = `conv-${l}-${f}`;
        const to = getPos(targetId);
        if (!to) continue;

        if (l === 0) {
          const from = getPos('input-0');
          if (from) {
            nextEdges.push({ fromId: 'input-0', toId: targetId, from, to });
          }
        } else {
          for (let pf = 0; pf < convFilters; pf++) {
            const fromId = `pool-${l - 1}-${pf}`;
            const from = getPos(fromId);
            if (from) {
              nextEdges.push({ fromId, toId: targetId, from, to });
            }
          }
        }

        // Conv l -> ReLU l (1-to-1)
        const reluId = `relu-${l}-${f}`;
        const toRelu = getPos(reluId);
        if (toRelu) {
          nextEdges.push({ fromId: targetId, toId: reluId, from: to, to: toRelu });
        }

        // ReLU l -> Pool l (1-to-1)
        const poolId = `pool-${l}-${f}`;
        const toPool = getPos(poolId);
        if (toRelu && toPool) {
          nextEdges.push({ fromId: reluId, toId: poolId, from: toRelu, to: toPool });
        }
      }
    }

    // Last Pool -> Dense
    const densePos = getPos('dense-0');
    if (densePos) {
      for (let pf = 0; pf < convFilters; pf++) {
        const fromId = `pool-${convLayers - 1}-${pf}`;
        const from = getPos(fromId);
        if (from) {
          nextEdges.push({ fromId, toId: 'dense-0', from, to: densePos });
        }
      }
    }

    // Dense -> Softmax
    const outPos = getPos('softmax-0');
    if (densePos && outPos) {
      nextEdges.push({ fromId: 'dense-0', toId: 'softmax-0', from: densePos, to: outPos });
    }

    setEdges(nextEdges);
  };

  useLayoutEffect(() => {
    computeEdges();
    const root = canvasRef.current;
    if (!root || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => computeEdges());
    ro.observe(root);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inputSize, convLayers, convFilters, denseNeurons, taskType, poolSize]);

  const handleSizeChange = (newSize) => {
    setInputSize(newSize);
    setInputGrid(makeCNNInputPattern('digit7', newSize));
  };

  const handleEditKernelWeight = (layer, filterIdx, r, c, ch, rawVal) => {
    const num = parseFloat(rawVal);
    setNetwork((prev) => {
      const next = structuredClone ? structuredClone(prev) : JSON.parse(JSON.stringify(prev));
      next.filters[layer][filterIdx][r][c][ch] = Number.isNaN(num) ? 0 : num;
      return next;
    });
  };

  const selectedIdStr = selectedNode
    ? `${selectedNode.type}-${selectedNode.layer}-${selectedNode.filter}`
    : null;
  const activeFocusId = hoveredNode || selectedIdStr;

  const tileCellSize = inputSize >= 16 ? 3 : inputSize >= 12 ? 3.5 : 5;

  // Detail inspector safe bounds
  const inspBlock = selectedNode ? forward.blocks[selectedNode.layer] : null;
  const inspFilterIdx =
    selectedNode && inspBlock ? Math.min(selectedNode.filter, convFilters - 1) : 0;
  const safeChannel =
    inspBlock && inspectChannel < inspBlock.inputChannels.length ? inspectChannel : 0;

  // Prepare calculation trace for hovered/selected pixel inside Detail Inspector
  const inspectorMath = useMemo(() => {
    if (!selectedNode || !inspBlock) return null;
    const { type, layer } = selectedNode;

    if (type === 'conv') {
      const outMap = inspBlock.convMaps[inspFilterIdx];
      const inMap = inspBlock.inputChannels[safeChannel];
      const r = Math.min(inspectCell.row, outMap.length - 1);
      const c = Math.min(inspectCell.col, outMap[0].length - 1);
      const half = Math.floor(kernelSize / 2);
      const startR = Math.max(0, r - half);
      const startC = Math.max(0, c - half);
      const rowSpan = Math.min(inMap.length - startR, r + half - startR + 1);
      const colSpan = Math.min(inMap[0].length - startC, c + half - startC + 1);
      const kernelSlice = network.filters[layer][inspFilterIdx].map((row) =>
        row.map((cell) => cell[safeChannel] || 0)
      );
      const biasVal = network.biases[layer][inspFilterIdx];

      return {
        mode: 'conv',
        inMap,
        outMap,
        kernelSlice,
        biasVal,
        r,
        c,
        highlightRect: { row: startR, col: startC, rowSpan, colSpan },
        outVal: outMap[r][c]
      };
    }

    if (type === 'relu') {
      const inMap = inspBlock.convMaps[inspFilterIdx];
      const outMap = inspBlock.reluMaps[inspFilterIdx];
      const r = Math.min(inspectCell.row, outMap.length - 1);
      const c = Math.min(inspectCell.col, outMap[0].length - 1);
      return {
        mode: 'relu',
        inMap,
        outMap,
        r,
        c,
        inVal: inMap[r][c],
        outVal: outMap[r][c]
      };
    }

    if (type === 'pool') {
      const inMap = inspBlock.reluMaps[inspFilterIdx];
      const outMap = inspBlock.poolMaps[inspFilterIdx];
      const r = Math.min(inspectCell.row, outMap.length - 1);
      const c = Math.min(inspectCell.col, outMap[0].length - 1);
      const startR = r * poolSize;
      const startC = c * poolSize;
      const rowSpan = Math.min(poolSize, inMap.length - startR);
      const colSpan = Math.min(poolSize, inMap[0].length - startC);

      return {
        mode: 'pool',
        inMap,
        outMap,
        r,
        c,
        highlightRect: { row: startR, col: startC, rowSpan, colSpan },
        outVal: outMap[r][c]
      };
    }

    return null;
  }, [selectedNode, inspBlock, inspFilterIdx, safeChannel, inspectCell, kernelSize, poolSize, network]);

  return (
    <div>
      {/* Architecture Configuration Bar */}
      <div className="cnn-config-bar">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '10px',
            marginBottom: '12px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '0.92rem' }}>
            <Sliders size={15} style={{ color: 'var(--color-primary)' }} />
            <span>CNN Architecture Controls (Live Recompute)</span>
          </div>
          <div className="ml-btn-row" style={{ marginTop: 0 }}>
            <button
              type="button"
              className="ml-btn ml-btn-primary ml-btn-sm"
              onClick={() => {
                setPulseCol(0);
                setIsAnimating(true);
              }}
            >
              <Play size={13} /> Animate Forward Pass
            </button>
            <button
              type="button"
              className="ml-btn ml-btn-success ml-btn-sm"
              onClick={() => {
                const nextStep = weightUpdates + 1;
                setWeightUpdates(nextStep);
                setNetwork((prev) => stepCNNWeights(prev, learningRate, nextStep));
              }}
            >
              <Sparkles size={13} /> Update Weights
            </button>
            <button
              type="button"
              className="ml-btn ml-btn-sm"
              onClick={() => {
                setNetwork(createCNNNetwork(config));
                setWeightUpdates(0);
              }}
            >
              <RotateCcw size={13} /> Reset Network
            </button>
          </div>
        </div>

        <div className="cnn-config-grid">
          <div className="ml-field" style={{ marginBottom: 0 }}>
            <label>Input Size</label>
            <select
              className="ml-select"
              value={inputSize}
              onChange={(e) => handleSizeChange(parseInt(e.target.value, 10))}
            >
              <option value={8}>8×8</option>
              <option value={12}>12×12</option>
              <option value={16}>16×16</option>
            </select>
          </div>
          <div className="ml-field" style={{ marginBottom: 0 }}>
            <label>
              Conv Blocks <strong>{convLayers}</strong>
            </label>
            <input
              type="range"
              className="ml-range"
              min="1"
              max="3"
              value={convLayers}
              onChange={(e) => setConvLayers(parseInt(e.target.value, 10))}
            />
          </div>
          <div className="ml-field" style={{ marginBottom: 0 }}>
            <label>
              Filters / Layer <strong>{convFilters}</strong>
            </label>
            <input
              type="range"
              className="ml-range"
              min="2"
              max="6"
              value={convFilters}
              onChange={(e) => setConvFilters(parseInt(e.target.value, 10))}
            />
          </div>
          <div className="ml-field" style={{ marginBottom: 0 }}>
            <label>Kernel Size</label>
            <select
              className="ml-select"
              value={kernelSize}
              onChange={(e) => setKernelSize(parseInt(e.target.value, 10))}
            >
              <option value={3}>3×3</option>
              <option value={5}>5×5</option>
            </select>
          </div>
          <div className="ml-field" style={{ marginBottom: 0 }}>
            <label>Pooling</label>
            <select
              className="ml-select"
              value={poolingType}
              onChange={(e) => setPoolingType(e.target.value)}
            >
              <option value="max">Max Pool (2×2)</option>
              <option value="average">Avg Pool (2×2)</option>
            </select>
          </div>
          <div className="ml-field" style={{ marginBottom: 0 }}>
            <label>
              Dense Neurons <strong>{denseNeurons}</strong>
            </label>
            <input
              type="range"
              className="ml-range"
              min="8"
              max="32"
              step="4"
              value={denseNeurons}
              onChange={(e) => setDenseNeurons(parseInt(e.target.value, 10))}
            />
          </div>
          <div className="ml-field" style={{ marginBottom: 0 }}>
            <label>Learning Rate</label>
            <input
              type="number"
              className="ml-input"
              step="0.01"
              min="0.001"
              max="0.5"
              value={learningRate}
              onChange={(e) => setLearningRate(Math.max(0.001, parseFloat(e.target.value) || 0.05))}
            />
          </div>
          <div className="ml-field" style={{ marginBottom: 0 }}>
            <label>Output Task</label>
            <select
              className="ml-select"
              value={taskType}
              onChange={(e) => setTaskType(e.target.value)}
            >
              <option value="digit">Digits (0–9)</option>
              <option value="shape">Shapes (4)</option>
              <option value="binary">Binary (2)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Live Stats Strip */}
      <div className="ml-stats-strip">
        <span className="ml-stat-chip">
          Total Parameters: <strong>{stats.totalParams.toLocaleString()}</strong>
        </span>
        <span className="ml-stat-chip">
          Layers: <strong>{stats.totalLayers}</strong>
        </span>
        <span className="ml-stat-chip">
          Feature Maps: <strong>{stats.totalFeatureMaps}</strong>
        </span>
        <span className="ml-stat-chip">
          Weight Steps: <strong>{weightUpdates}</strong>
        </span>
        <span className="ml-stat-chip">
          Prediction:{' '}
          <strong>
            {forward.topClass?.label} ({((forward.topClass?.prob || 0) * 100).toFixed(1)}%)
          </strong>
        </span>
      </div>

      {/* CNN Explainer Horizontal Architecture Pipeline */}
      <div className="cnn-pipeline-shell">
        <div className="cnn-pipeline-canvas" ref={canvasRef}>
          {/* SVG Connections Overlay */}
          <svg
            className="cnn-svg-edges"
            width={svgDims.w}
            height={svgDims.h}
            aria-hidden="true"
          >
            {edges.map((edge, idx) => {
              const isRelated =
                activeFocusId &&
                (edge.fromId === activeFocusId || edge.toId === activeFocusId);
              const isDimmed = activeFocusId && !isRelated;
              const x1 = edge.from.rightX;
              const y1 = edge.from.midY;
              const x2 = edge.to.leftX;
              const y2 = edge.to.midY;
              const cx = (x1 + x2) / 2;

              return (
                <path
                  key={idx}
                  d={`M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`}
                  fill="none"
                  stroke={isRelated ? '#2563eb' : '#94a3b8'}
                  strokeWidth={isRelated ? 2.2 : 1.1}
                  strokeOpacity={isDimmed ? 0.14 : isRelated ? 0.92 : 0.42}
                />
              );
            })}
          </svg>

          {/* Column 0: Interactive Drawable Input Canvas */}
          <div className={`cnn-col ${pulseCol === 0 ? 'is-pulse' : ''}`}>
            <div className="cnn-col-header">
              <span className="cnn-col-title">Input Image</span>
              <span className="cnn-col-shape">
                {inputSize}×{inputSize}×1
              </span>
            </div>
            <div
              data-node-id="input-0"
              className="cnn-fmap-tile"
              style={{ cursor: 'crosshair', padding: '6px' }}
              onMouseEnter={() => setHoveredNode('input-0')}
              onMouseLeave={() => setHoveredNode(null)}
            >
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
                        width: inputSize >= 16 ? '8px' : inputSize >= 12 ? '11px' : '15px',
                        height: inputSize >= 16 ? '8px' : inputSize >= 12 ? '11px' : '15px',
                        fontSize: '0px'
                      }}
                      onMouseDown={() => {
                        const nextV = val === 1 ? 0 : 1;
                        setIsDrawing(true);
                        setDrawVal(nextV);
                        setInputGrid((prev) =>
                          prev.map((ra, ri) =>
                            ra.map((v, ci) => (ri === r && ci === c ? nextV : v))
                          )
                        );
                      }}
                      onMouseEnter={() => {
                        if (!isDrawing) return;
                        setInputGrid((prev) =>
                          prev.map((ra, ri) =>
                            ra.map((v, ci) => (ri === r && ci === c ? drawVal : v))
                          )
                        );
                      }}
                    />
                  ))
                )}
              </div>
              <span className="cnn-fmap-label">Draw (Click/Drag)</span>
            </div>

            <div className="ml-pill-group" style={{ maxWidth: '165px', justifyContent: 'center' }}>
              {[
                { k: 'digit7', l: '7' },
                { k: 'digit0', l: '0' },
                { k: 'edge', l: 'X' },
                { k: 'square', l: 'Box' },
                { k: 'random', l: 'Rand' },
                { k: 'clear', l: 'Clr' }
              ].map((p) => (
                <button
                  key={p.k}
                  type="button"
                  className="ml-pill"
                  onClick={() => setInputGrid(makeCNNInputPattern(p.k, inputSize))}
                >
                  {p.l}
                </button>
              ))}
            </div>
          </div>

          {/* Convolutional Blocks */}
          {forward.blocks.map((block, bIdx) => {
            const cSize = block.convMaps[0].length;
            const pSize = block.poolMaps[0].length;
            const baseCol = 1 + bIdx * 3;
            const tileSizePx = Math.max(4, Math.round((tileCellSize * inputSize) / cSize));
            const poolCellPx = Math.max(5, Math.round((tileCellSize * inputSize) / Math.max(2, pSize)));

            return (
              <React.Fragment key={`blk-${bIdx}`}>
                {/* Conv Layer Column */}
                <div className={`cnn-col ${pulseCol === baseCol ? 'is-pulse' : ''}`}>
                  <div className="cnn-col-header">
                    <span className="cnn-col-title">Conv {bIdx + 1}</span>
                    <span className="cnn-col-shape">
                      {cSize}×{cSize}×{convFilters}
                    </span>
                  </div>
                  <div className="cnn-node-stack">
                    {block.convMaps.map((map, fIdx) => {
                      const nid = `conv-${bIdx}-${fIdx}`;
                      const isSel = selectedIdStr === nid;
                      return (
                        <div
                          key={nid}
                          data-node-id={nid}
                          className={`cnn-fmap-tile ${isSel ? 'is-selected' : ''}`}
                          onMouseEnter={() => setHoveredNode(nid)}
                          onMouseLeave={() => setHoveredNode(null)}
                          onClick={() => {
                            setSelectedNode({ type: 'conv', layer: bIdx, filter: fIdx });
                            setInspectChannel(0);
                            setBottomTab('inspector');
                          }}
                          title="Click to inspect receptive field & editable kernel"
                        >
                          <HeatmapCanvas
                            data={map}
                            mode="diverging"
                            cellSize={Math.min(7, tileSizePx)}
                          />
                          <span className="cnn-fmap-label">Filter {fIdx + 1}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* ReLU Column */}
                <div className={`cnn-col ${pulseCol === baseCol + 1 ? 'is-pulse' : ''}`}>
                  <div className="cnn-col-header">
                    <span className="cnn-col-title">ReLU {bIdx + 1}</span>
                    <span className="cnn-col-shape">
                      {cSize}×{cSize}×{convFilters}
                    </span>
                  </div>
                  <div className="cnn-node-stack">
                    {block.reluMaps.map((map, fIdx) => {
                      const nid = `relu-${bIdx}-${fIdx}`;
                      const isSel = selectedIdStr === nid;
                      return (
                        <div
                          key={nid}
                          data-node-id={nid}
                          className={`cnn-fmap-tile ${isSel ? 'is-selected' : ''}`}
                          onMouseEnter={() => setHoveredNode(nid)}
                          onMouseLeave={() => setHoveredNode(null)}
                          onClick={() => {
                            setSelectedNode({ type: 'relu', layer: bIdx, filter: fIdx });
                            setBottomTab('inspector');
                          }}
                          title="Click to inspect ReLU activation"
                        >
                          <HeatmapCanvas
                            data={map}
                            mode="relu"
                            cellSize={Math.min(7, tileSizePx)}
                          />
                          <span className="cnn-fmap-label">ReLU {fIdx + 1}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Pool Column */}
                <div className={`cnn-col ${pulseCol === baseCol + 2 ? 'is-pulse' : ''}`}>
                  <div className="cnn-col-header">
                    <span className="cnn-col-title">
                      {poolingType === 'max' ? 'MaxPool' : 'AvgPool'} {bIdx + 1}
                    </span>
                    <span className="cnn-col-shape">
                      {pSize}×{pSize}×{convFilters}
                    </span>
                  </div>
                  <div className="cnn-node-stack">
                    {block.poolMaps.map((map, fIdx) => {
                      const nid = `pool-${bIdx}-${fIdx}`;
                      const isSel = selectedIdStr === nid;
                      return (
                        <div
                          key={nid}
                          data-node-id={nid}
                          className={`cnn-fmap-tile ${isSel ? 'is-selected' : ''}`}
                          onMouseEnter={() => setHoveredNode(nid)}
                          onMouseLeave={() => setHoveredNode(null)}
                          onClick={() => {
                            setSelectedNode({ type: 'pool', layer: bIdx, filter: fIdx });
                            setBottomTab('inspector');
                          }}
                          title="Click to inspect pooling window"
                        >
                          <HeatmapCanvas
                            data={map}
                            mode="pool"
                            cellSize={Math.min(9, poolCellPx)}
                          />
                          <span className="cnn-fmap-label">Pool {fIdx + 1}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </React.Fragment>
            );
          })}

          {/* Flatten + Dense Column */}
          <div className={`cnn-col ${pulseCol === convLayers * 3 + 1 ? 'is-pulse' : ''}`}>
            <div className="cnn-col-header">
              <span className="cnn-col-title">Flatten & Dense</span>
              <span className="cnn-col-shape">
                {forward.flattened.length} &rarr; {denseNeurons}
              </span>
            </div>
            <div
              data-node-id="dense-0"
              className="cnn-dense-strip"
              onMouseEnter={() => setHoveredNode('dense-0')}
              onMouseLeave={() => setHoveredNode(null)}
              title={`Dense layer (${denseNeurons} ReLU neurons)`}
            >
              {forward.denseOut.slice(0, 16).map((val, dIdx) => {
                const alpha = Math.min(1, 0.12 + val * 0.75);
                return (
                  <div
                    key={dIdx}
                    className="cnn-dense-dot"
                    style={{ backgroundColor: `rgba(37, 99, 235, ${alpha})` }}
                    title={`Dense neuron ${dIdx + 1}: ${val.toFixed(3)}`}
                  />
                );
              })}
              {forward.denseOut.length > 16 && (
                <span className="cnn-fmap-label" style={{ textAlign: 'center' }}>
                  +{forward.denseOut.length - 16}
                </span>
              )}
            </div>
          </div>

          {/* Softmax Output Column */}
          <div className={`cnn-col ${pulseCol === convLayers * 3 + 2 ? 'is-pulse' : ''}`}>
            <div className="cnn-col-header">
              <span className="cnn-col-title">Softmax Output</span>
              <span className="cnn-col-shape">{forward.probabilities.length} classes</span>
            </div>
            <div
              data-node-id="softmax-0"
              className="cnn-softmax-list"
              onMouseEnter={() => setHoveredNode('softmax-0')}
              onMouseLeave={() => setHoveredNode(null)}
            >
              {forward.probabilities.map((p) => {
                const isTop = forward.topClass && p.label === forward.topClass.label;
                return (
                  <div key={p.label} className={`cnn-prob-row ${isTop ? 'is-top' : ''}`}>
                    <div className="cnn-prob-label-line">
                      <span>{p.label}</span>
                      <span>{(p.prob * 100).toFixed(1)}%</span>
                    </div>
                    <div className="cnn-prob-track">
                      <div
                        className="cnn-prob-fill"
                        style={{ width: `${Math.max(2, p.prob * 100)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Tabs: Detail Inspector / Layer-by-Layer Math / All Filters */}
      <div className="ml-view-tabs">
        <button
          type="button"
          className={`ml-pill ${bottomTab === 'inspector' ? 'active' : ''}`}
          onClick={() => setBottomTab('inspector')}
        >
          Interactive Detail Inspector
        </button>
        <button
          type="button"
          className={`ml-pill ${bottomTab === 'math' ? 'active' : ''}`}
          onClick={() => setBottomTab('math')}
        >
          Layer-by-Layer Tensor Shapes
        </button>
        <button
          type="button"
          className={`ml-pill ${bottomTab === 'filters' ? 'active' : ''}`}
          onClick={() => setBottomTab('filters')}
        >
          All Learnable Filters ({convLayers * convFilters})
        </button>
      </div>

      {/* Interactive Detail-on-Demand Inspector */}
      {bottomTab === 'inspector' && selectedNode && inspectorMath && (
        <div className="cnn-inspector-card">
          <div className="cnn-inspector-header">
            <div className="cnn-inspector-title">
              Inspecting{' '}
              {selectedNode.type === 'conv'
                ? `Conv Layer ${selectedNode.layer + 1} · Filter ${inspFilterIdx + 1}`
                : selectedNode.type === 'relu'
                ? `ReLU Layer ${selectedNode.layer + 1} · Map ${inspFilterIdx + 1}`
                : `Pooling Layer ${selectedNode.layer + 1} (${poolingType}) · Map ${inspFilterIdx + 1}`}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {selectedNode.type === 'conv' && inspBlock && inspBlock.inputChannels.length > 1 && (
                <select
                  className="ml-select"
                  style={{ width: 'auto', padding: '4px 8px', fontSize: '0.78rem' }}
                  value={safeChannel}
                  onChange={(e) => setInspectChannel(parseInt(e.target.value, 10))}
                >
                  {inspBlock.inputChannels.map((_, chIdx) => (
                    <option key={chIdx} value={chIdx}>
                      Input Channel {chIdx + 1}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                className="ml-btn ml-btn-sm"
                onClick={() => setSelectedNode(null)}
                title="Close Inspector"
              >
                <X size={13} /> Hide
              </button>
            </div>
          </div>

          <div className="cnn-inspector-body">
            {/* Left: Source Matrix */}
            <div className="ml-conv-block">
              <span className="ml-conv-block-label">
                {inspectorMath.mode === 'conv'
                  ? `Input Channel ${safeChannel + 1} (${inspectorMath.inMap.length}×${inspectorMath.inMap.length})`
                  : inspectorMath.mode === 'relu'
                  ? `Pre-ReLU Conv Output`
                  : `ReLU Input Map`}
              </span>
              <HeatmapCanvas
                data={inspectorMath.inMap}
                mode={
                  inspectorMath.mode === 'conv' && selectedNode.layer === 0
                    ? 'input'
                    : inspectorMath.mode === 'pool'
                    ? 'relu'
                    : 'diverging'
                }
                cellSize={Math.max(14, Math.min(24, Math.floor(210 / inspectorMath.inMap.length)))}
                highlightRect={inspectorMath.highlightRect || null}
                activeCell={
                  inspectorMath.mode === 'relu'
                    ? { row: inspectorMath.r, col: inspectorMath.c }
                    : null
                }
              />
            </div>

            {/* Middle: Editable Kernel (Conv) or Operator */}
            {inspectorMath.mode === 'conv' ? (
              <>
                <span className="ml-conv-op">*</span>
                <div className="ml-conv-block">
                  <span className="ml-conv-block-label">
                    Editable Kernel (Ch {safeChannel + 1})
                  </span>
                  <div
                    className="ml-kernel-edit-grid"
                    style={{ gridTemplateColumns: `repeat(${kernelSize}, 1fr)` }}
                  >
                    {inspectorMath.kernelSlice.map((rowArr, kr) =>
                      rowArr.map((kVal, kc) => (
                        <input
                          key={`${kr}-${kc}`}
                          type="number"
                          step="0.05"
                          className="ml-kernel-input"
                          style={{
                            width: '46px',
                            backgroundColor:
                              kVal > 0
                                ? 'rgba(37, 99, 235, 0.14)'
                                : kVal < 0
                                ? 'rgba(239, 68, 68, 0.14)'
                                : 'var(--color-surface)',
                            color: 'var(--color-text-main)'
                          }}
                          value={kVal}
                          onChange={(e) =>
                            handleEditKernelWeight(
                              selectedNode.layer,
                              inspFilterIdx,
                              kr,
                              kc,
                              safeChannel,
                              e.target.value
                            )
                          }
                        />
                      ))
                    )}
                  </div>
                  <span style={{ fontSize: '0.73rem', color: 'var(--color-text-muted)' }}>
                    Bias: {inspectorMath.biasVal.toFixed(3)} (Edit weights to see Softmax update!)
                  </span>
                </div>
                <span className="ml-conv-op">=</span>
              </>
            ) : (
              <span className="ml-conv-op">&rarr;</span>
            )}

            {/* Right: Output Matrix (Hover/Click pixel to inspect) */}
            <div className="ml-conv-block">
              <span className="ml-conv-block-label">
                Output Feature Map (Hover/Click Pixel)
              </span>
              <HeatmapCanvas
                data={inspectorMath.outMap}
                mode={
                  inspectorMath.mode === 'relu'
                    ? 'relu'
                    : inspectorMath.mode === 'pool'
                    ? 'pool'
                    : 'diverging'
                }
                cellSize={Math.max(16, Math.min(26, Math.floor(210 / inspectorMath.outMap.length)))}
                activeCell={{ row: inspectorMath.r, col: inspectorMath.c }}
                onHoverCell={(cell) => {
                  if (cell) setInspectCell({ row: cell.row, col: cell.col });
                }}
                onClickCell={(cell) => {
                  if (cell) setInspectCell({ row: cell.row, col: cell.col });
                }}
              />
            </div>
          </div>

          <div className="ml-equation-box">
            {inspectorMath.mode === 'conv' && (
              <span>
                <strong>Output [{inspectorMath.r}, {inspectorMath.c}] = {inspectorMath.outVal.toFixed(3)}</strong>{' '}
                — Sum over {inspBlock.inputChannels.length} channel(s) &times; {kernelSize}×{kernelSize} receptive patch + bias ({inspectorMath.biasVal.toFixed(3)}).
              </span>
            )}
            {inspectorMath.mode === 'relu' && (
              <span>
                <strong>ReLU [{inspectorMath.r}, {inspectorMath.c}]:</strong>{' '}
                max(0, {inspectorMath.inVal.toFixed(3)}) ={' '}
                <strong>{inspectorMath.outVal.toFixed(3)}</strong>
                {inspectorMath.inVal < 0 ? ' (Negative value suppressed to 0)' : ' (Passed linearly)'}
              </span>
            )}
            {inspectorMath.mode === 'pool' && (
              <span>
                <strong>{poolingType === 'max' ? 'Max' : 'Average'} Pool [{inspectorMath.r}, {inspectorMath.c}]:</strong>{' '}
                Aggregates {poolSize}×{poolSize} ReLU patch [{inspectorMath.highlightRect.row}..
                {inspectorMath.highlightRect.row + inspectorMath.highlightRect.rowSpan - 1},{' '}
                {inspectorMath.highlightRect.col}..
                {inspectorMath.highlightRect.col + inspectorMath.highlightRect.colSpan - 1}] &rarr;{' '}
                <strong>{inspectorMath.outVal.toFixed(3)}</strong>
              </span>
            )}
          </div>
        </div>
      )}

      {bottomTab === 'inspector' && !selectedNode && (
        <div className="ml-status-banner">
          Click any <strong>Conv</strong>, <strong>ReLU</strong>, or <strong>Pool</strong> tile in the architecture diagram above to open its interactive Detail-on-Demand inspector.
        </div>
      )}

      {bottomTab === 'math' && (
        <div className="ml-steps-log">
          <div className="ml-step-item">
            <strong>Input Layer:</strong> Shape {inputSize}×{inputSize}×1 ({inputSize * inputSize} input pixels)
          </div>
          {forward.blocks.map((blk, i) => {
            const cSize = blk.convMaps[0].length;
            const pSize = blk.poolMaps[0].length;
            const inCh = i === 0 ? 1 : convFilters;
            return (
              <div key={i} className="ml-step-item is-update">
                <strong>Block {i + 1}:</strong> Conv ({kernelSize}×{kernelSize}, {inCh}&rarr;{convFilters} ch, padding=same) &rarr;{' '}
                <span className="ml-mono">{cSize}×{cSize}×{convFilters}</span> &rarr; ReLU &rarr;{' '}
                {poolingType === 'max' ? 'Max' : 'Avg'}Pool ({poolSize}×{poolSize}) &rarr;{' '}
                <span className="ml-mono">{pSize}×{pSize}×{convFilters}</span>
              </div>
            );
          })}
          <div className="ml-step-item">
            <strong>Flatten &rarr; Dense &rarr; Softmax:</strong>{' '}
            <span className="ml-mono">
              {forward.flattened.length}D vector &rarr; {denseNeurons} ReLU neurons &rarr;{' '}
              {forward.probabilities.length} Softmax probabilities
            </span>{' '}
            (Top class: <strong>{forward.topClass?.label}</strong>)
          </div>
        </div>
      )}

      {bottomTab === 'filters' && (
        <div className="cnn-filters-grid">
          {network.filters.map((layerFilters, lIdx) =>
            layerFilters.map((kernel3D, fIdx) => {
              const slice2D = kernel3D.map((row) => row.map((chArr) => chArr[0] || 0));
              return (
                <div key={`flt-${lIdx}-${fIdx}`} className="cnn-filter-card">
                  <div style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                    L{lIdx + 1} · Filter {fIdx + 1}
                  </div>
                  <HeatmapCanvas
                    data={slice2D}
                    mode="diverging"
                    cellSize={kernelSize === 5 ? 20 : 28}
                    showValues
                  />
                  <span style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)' }}>
                    bias: {network.biases[lIdx][fIdx].toFixed(3)}
                  </span>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
