// CNN Forward Pass, Parameter Counter, and Weight Update Engine

export const CNN_CLASS_SETS = {
  digit: [
    'Digit 0', 'Digit 1', 'Digit 2', 'Digit 3', 'Digit 4',
    'Digit 5', 'Digit 6', 'Digit 7', 'Digit 8', 'Digit 9'
  ],
  shape: ['Circle', 'Square', 'Triangle', 'Line'],
  binary: ['Class A', 'Class B']
};

function detRand(seed) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

const STARTER_3X3 = [
  [
    [-1, 0, 1],
    [-2, 0, 2],
    [-1, 0, 1]
  ],
  [
    [-1, -2, -1],
    [0, 0, 0],
    [1, 2, 1]
  ],
  [
    [-1, -1, -1],
    [-1, 8, -1],
    [-1, -1, -1]
  ],
  [
    [0, -1, 0],
    [-1, 5, -1],
    [0, -1, 0]
  ]
];

export function makeCNNInputPattern(kind, size) {
  const grid = Array.from({ length: size }, () => Array(size).fill(0));
  for (let i = 0; i < size; i++) {
    for (let j = 0; j < size; j++) {
      if (kind === 'digit7') {
        const diagCol = size - 2 - Math.floor(((i - 1) * (size - 3)) / Math.max(1, size - 2));
        if (i === 1 && j >= 1 && j <= size - 2) grid[i][j] = 1;
        else if (i > 1 && i < size - 1 && Math.abs(j - diagCol) <= 0) grid[i][j] = 1;
      } else if (kind === 'digit0') {
        const cy = (size - 1) / 2;
        const cx = (size - 1) / 2;
        const dist = Math.sqrt((i - cy) ** 2 + (j - cx) ** 2);
        const rOuter = size * 0.38;
        const rInner = size * 0.2;
        if (dist <= rOuter && dist >= rInner) grid[i][j] = 1;
      } else if (kind === 'edge') {
        if (i === j || i === size - 1 - j || i === 0 || i === size - 1 || j === 0 || j === size - 1) {
          grid[i][j] = 1;
        }
      } else if (kind === 'square') {
        if (
          ((i === 2 || i === size - 3) && j >= 2 && j <= size - 3) ||
          ((j === 2 || j === size - 3) && i >= 2 && i <= size - 3)
        ) {
          grid[i][j] = 1;
        }
      } else if (kind === 'random') {
        grid[i][j] = detRand((i + 1) * 31 + (j + 1) * 17) > 0.65 ? 1 : 0;
      }
    }
  }
  return grid;
}

export function createCNNNetwork(config) {
  const {
    inputSize,
    convLayers,
    convFilters,
    kernelSize,
    poolSize,
    denseNeurons,
    taskType
  } = config;

  const numClasses = (CNN_CLASS_SETS[taskType] || CNN_CLASS_SETS.digit).length;
  const filters = [];
  const biases = [];

  for (let l = 0; l < convLayers; l++) {
    const inCh = l === 0 ? 1 : convFilters;
    const layerFilters = [];
    const layerBiases = [];
    const limit = Math.sqrt(2 / (kernelSize * kernelSize * inCh));

    for (let f = 0; f < convFilters; f++) {
      const kernel = [];
      for (let r = 0; r < kernelSize; r++) {
        const row = [];
        for (let c = 0; c < kernelSize; c++) {
          const chWeights = [];
          for (let ch = 0; ch < inCh; ch++) {
            if (l === 0 && ch === 0 && kernelSize === 3 && f < STARTER_3X3.length) {
              chWeights.push(Number((STARTER_3X3[f][r][c] * 0.35).toFixed(3)));
            } else {
              const seed = (l + 1) * 10000 + (f + 1) * 1000 + (r * kernelSize + c) * 37 + ch;
              chWeights.push(Number((((detRand(seed) * 2 - 1) * limit) * 0.85).toFixed(3)));
            }
          }
          row.push(chWeights);
        }
        kernel.push(row);
      }
      layerFilters.push(kernel);
      layerBiases.push(Number(((detRand((l + 1) * 500 + f) * 2 - 1) * 0.08).toFixed(3)));
    }
    filters.push(layerFilters);
    biases.push(layerBiases);
  }

  let spatial = inputSize;
  for (let l = 0; l < convLayers; l++) {
    spatial = Math.max(1, Math.floor(spatial / poolSize));
  }
  const flattenedSize = Math.max(1, spatial * spatial * convFilters);

  const denseWeights = [];
  const denseBiases = [];
  const denseScale = Math.sqrt(2 / flattenedSize);
  for (let d = 0; d < denseNeurons; d++) {
    const row = [];
    for (let k = 0; k < flattenedSize; k++) {
      row.push(Number(((detRand(100000 + d * 131 + k) * 2 - 1) * denseScale).toFixed(3)));
    }
    denseWeights.push(row);
    denseBiases.push(Number(((detRand(200000 + d) * 2 - 1) * 0.05).toFixed(3)));
  }

  const outputWeights = [];
  const outputBiases = [];
  const outScale = Math.sqrt(2 / denseNeurons);
  for (let cls = 0; cls < numClasses; cls++) {
    const row = [];
    for (let d = 0; d < denseNeurons; d++) {
      row.push(Number(((detRand(300000 + cls * 97 + d) * 2 - 1) * outScale).toFixed(3)));
    }
    outputWeights.push(row);
    outputBiases.push(Number(((detRand(400000 + cls) * 2 - 1) * 0.05).toFixed(3)));
  }

  return {
    config: { ...config, flattenedSize, numClasses, finalSpatial: spatial },
    filters,
    biases,
    denseWeights,
    denseBiases,
    outputWeights,
    outputBiases
  };
}

function convolveSame(channels, filter3D, bias, kernelSize) {
  const inCh = channels.length;
  const H = channels[0].length;
  const W = channels[0][0].length;
  const half = Math.floor(kernelSize / 2);
  const out = Array.from({ length: H }, () => Array(W).fill(0));

  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      let sum = bias;
      for (let ch = 0; ch < inCh; ch++) {
        for (let kr = 0; kr < kernelSize; kr++) {
          for (let kc = 0; kc < kernelSize; kc++) {
            const ir = r - half + kr;
            const ic = c - half + kc;
            if (ir >= 0 && ir < H && ic >= 0 && ic < W) {
              sum += (channels[ch][ir][ic] || 0) * (filter3D[kr][kc][ch] || 0);
            }
          }
        }
      }
      out[r][c] = Number(sum.toFixed(3));
    }
  }
  return out;
}

function relu2D(map) {
  return map.map((row) => row.map((v) => Number(Math.max(0, v).toFixed(3))));
}

function pool2D(map, poolSize, poolType) {
  const H = map.length;
  const W = map[0].length;
  const outH = Math.max(1, Math.floor(H / poolSize));
  const outW = Math.max(1, Math.floor(W / poolSize));
  const out = Array.from({ length: outH }, () => Array(outW).fill(0));

  for (let r = 0; r < outH; r++) {
    for (let c = 0; c < outW; c++) {
      const vals = [];
      for (let pr = 0; pr < poolSize; pr++) {
        for (let pc = 0; pc < poolSize; pc++) {
          const sr = r * poolSize + pr;
          const sc = c * poolSize + pc;
          if (sr < H && sc < W) {
            vals.push(map[sr][sc]);
          }
        }
      }
      if (vals.length === 0) {
        out[r][c] = 0;
      } else if (poolType === 'max') {
        out[r][c] = Number(Math.max(...vals).toFixed(3));
      } else {
        out[r][c] = Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(3));
      }
    }
  }
  return out;
}

export function runCNNForward(network, inputGrid) {
  const { config, filters, biases, denseWeights, denseBiases, outputWeights, outputBiases } =
    network;
  const { convLayers, convFilters, kernelSize, poolSize, poolingType, denseNeurons, taskType } =
    config;

  let currentChannels = [inputGrid];
  const blocks = [];

  for (let l = 0; l < convLayers; l++) {
    const convMaps = [];
    const reluMaps = [];
    const poolMaps = [];

    for (let f = 0; f < convFilters; f++) {
      const convOut = convolveSame(currentChannels, filters[l][f], biases[l][f], kernelSize);
      const reluOut = relu2D(convOut);
      const poolOut = pool2D(reluOut, poolSize, poolingType);
      convMaps.push(convOut);
      reluMaps.push(reluOut);
      poolMaps.push(poolOut);
    }

    blocks.push({
      layerIndex: l,
      inputChannels: currentChannels,
      convMaps,
      reluMaps,
      poolMaps
    });

    currentChannels = poolMaps;
  }

  // Flatten
  const flattened = [];
  for (let ch = 0; ch < currentChannels.length; ch++) {
    for (let r = 0; r < currentChannels[ch].length; r++) {
      for (let c = 0; c < currentChannels[ch][r].length; c++) {
        flattened.push(currentChannels[ch][r][c]);
      }
    }
  }

  // Dense (ReLU)
  const denseOut = [];
  for (let d = 0; d < denseNeurons; d++) {
    let sum = denseBiases[d] || 0;
    const wRow = denseWeights[d] || [];
    for (let k = 0; k < flattened.length; k++) {
      sum += flattened[k] * (wRow[k] || 0);
    }
    denseOut.push(Number(Math.max(0, sum).toFixed(3)));
  }

  // Output logits + stable Softmax
  const labels = CNN_CLASS_SETS[taskType] || CNN_CLASS_SETS.digit;
  const logits = [];
  for (let cls = 0; cls < labels.length; cls++) {
    let sum = outputBiases[cls] || 0;
    const wRow = outputWeights[cls] || [];
    for (let d = 0; d < denseOut.length; d++) {
      sum += denseOut[d] * (wRow[d] || 0);
    }
    logits.push(sum);
  }

  const maxLogit = Math.max(...logits);
  const exps = logits.map((v) => Math.exp(v - maxLogit));
  const sumExp = exps.reduce((a, b) => a + b, 0) || 1;
  const probabilities = exps.map((e, i) => ({
    label: labels[i],
    prob: e / sumExp,
    logit: logits[i]
  }));

  let topClass = probabilities[0];
  probabilities.forEach((p) => {
    if (p.prob > topClass.prob) topClass = p;
  });

  return {
    blocks,
    flattened,
    denseOut,
    probabilities,
    topClass
  };
}

export function countCNNParameters(network) {
  const { config, filters } = network;
  let convParams = 0;
  for (let l = 0; l < filters.length; l++) {
    const inCh = l === 0 ? 1 : config.convFilters;
    convParams += config.convFilters * (config.kernelSize * config.kernelSize * inCh + 1);
  }
  const denseParams = config.flattenedSize * config.denseNeurons + config.denseNeurons;
  const outParams = config.denseNeurons * config.numClasses + config.numClasses;
  return {
    convParams,
    denseParams,
    outParams,
    totalParams: convParams + denseParams + outParams,
    totalLayers: config.convLayers * 3 + 3,
    totalFeatureMaps: config.convLayers * config.convFilters
  };
}

export function stepCNNWeights(network, learningRate = 0.01, stepCounter = 1) {
  const clone = structuredClone ? structuredClone(network) : JSON.parse(JSON.stringify(network));
  let idx = stepCounter * 97;

  clone.filters.forEach((layer) =>
    layer.forEach((f) =>
      f.forEach((row) =>
        row.forEach((chArr) => {
          for (let ch = 0; ch < chArr.length; ch++) {
            idx += 1;
            const grad = (detRand(idx) * 2 - 1) * 1.5;
            chArr[ch] = Number((chArr[ch] - learningRate * grad).toFixed(3));
          }
        })
      )
    )
  );

  clone.outputWeights.forEach((row) => {
    for (let i = 0; i < row.length; i++) {
      idx += 1;
      const grad = (detRand(idx) * 2 - 1) * 1.8;
      row[i] = Number((row[i] - learningRate * grad).toFixed(3));
    }
  });

  return clone;
}
