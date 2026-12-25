// Real Multi-Layer Perceptron Engine with Chain-Rule Backpropagation & Full Gradient Trace

export const INPUT_FEATURE_META = [
  { id: 'x1', label: 'x₁', desc: 'x₁' },
  { id: 'x2', label: 'x₂', desc: 'x₂' },
  { id: 'x3', label: 'x₁²', desc: 'x₁² (quadratic)' },
  { id: 'x4', label: 'x₁x₂', desc: 'x₁·x₂ (interaction)' }
];

export function activate(type, z) {
  switch (type) {
    case 'relu':
      return z > 0 ? z : 0.01 * z; // Leaky ReLU stability on small nets
    case 'tanh':
      return Math.tanh(z);
    case 'sigmoid':
    default: {
      const clamped = Math.max(-20, Math.min(20, z));
      return 1 / (1 + Math.exp(-clamped));
    }
  }
}

export function activateDeriv(type, z, a) {
  switch (type) {
    case 'relu':
      return z > 0 ? 1 : 0.01;
    case 'tanh':
      return 1 - a * a;
    case 'sigmoid':
    default:
      return a * (1 - a);
  }
}

/**
 * Expands 2D coordinates [x1, x2] into up to 4 active polynomial features
 * (x1, x2, x1^2, x1*x2) so extra input neurons receive live non-zero signal.
 */
export function expandMLPInputs(rawInputs, inputCount) {
  const x1 = Number(rawInputs?.[0]) || 0;
  const x2 = Number(rawInputs?.[1]) || 0;
  const expanded = [];
  for (let i = 0; i < inputCount; i++) {
    if (rawInputs && i < rawInputs.length && rawInputs[i] !== undefined && rawInputs[i] !== null) {
      expanded.push(Number(rawInputs[i]) || 0);
    } else if (i === 2) {
      expanded.push(Number((x1 * x1).toFixed(4)));
    } else if (i === 3) {
      expanded.push(Number((x1 * x2).toFixed(4)));
    } else {
      expanded.push(0);
    }
  }
  return expanded;
}

function seededRand(seed) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function neuronName(lIdx, nIdx, totalLayers) {
  if (lIdx === 0) return INPUT_FEATURE_META[nIdx]?.label || `x${nIdx + 1}`;
  if (lIdx === totalLayers - 1) return `y${nIdx + 1}`;
  return `h${lIdx},${nIdx + 1}`;
}

export function getWeightSeqNumber(layerSizes, lIdx, fromIdx, toIdx) {
  let offset = 0;
  for (let l = 0; l < lIdx; l++) {
    offset += layerSizes[l] * layerSizes[l + 1];
  }
  return offset + toIdx * layerSizes[lIdx] + fromIdx + 1;
}

/**
 * Creates an MLP network given layer sizes e.g. [2, 4, 1].
 * weights[l][to][from], biases[l][to]
 */
export function createMLPNetwork(layerSizes, seedOffset = 1) {
  const weights = [];
  const biases = [];
  let counter = seedOffset * 100;

  for (let l = 0; l < layerSizes.length - 1; l++) {
    const inSize = layerSizes[l];
    const outSize = layerSizes[l + 1];
    const scale = Math.sqrt(6 / (inSize + outSize)) * 1.4;
    const layerW = [];
    const layerB = [];

    for (let j = 0; j < outSize; j++) {
      const row = [];
      for (let i = 0; i < inSize; i++) {
        counter += 1;
        row.push((seededRand(counter) * 2 - 1) * scale);
      }
      layerW.push(row);
      counter += 1;
      layerB.push((seededRand(counter) * 2 - 1) * 0.35);
    }
    weights.push(layerW);
    biases.push(layerB);
  }

  return { layerSizes, weights, biases };
}

/**
 * Forward pass returning pre-activations (zs) and activations per layer.
 * Output layer always uses sigmoid so binary [0,1] targets train smoothly across hidden activations.
 */
export function forwardMLP(network, inputs, hiddenActivation = 'sigmoid') {
  const { layerSizes, weights, biases } = network;
  const expandedInput = expandMLPInputs(inputs, layerSizes[0]);

  const activations = [expandedInput];
  const zs = [expandedInput];

  for (let l = 0; l < weights.length; l++) {
    const prevA = activations[l];
    const isOutput = l === weights.length - 1;
    const actType = isOutput ? 'sigmoid' : hiddenActivation;
    const layerZ = [];
    const layerA = [];

    for (let j = 0; j < weights[l].length; j++) {
      let sum = biases[l][j];
      for (let i = 0; i < prevA.length; i++) {
        sum += weights[l][j][i] * prevA[i];
      }
      layerZ.push(sum);
      layerA.push(activate(actType, sum));
    }

    zs.push(layerZ);
    activations.push(layerA);
  }

  return { zs, activations };
}

export function computeDatasetMSE(network, dataset, hiddenActivation = 'sigmoid') {
  if (!dataset || dataset.length === 0) return 0;
  let totalSqErr = 0;
  for (let sIdx = 0; sIdx < dataset.length; sIdx++) {
    const sample = dataset[sIdx];
    const { activations } = forwardMLP(network, sample.inputs, hiddenActivation);
    const outA = activations[activations.length - 1];
    const outSize = outA.length;
    let sampleSqErr = 0;
    for (let k = 0; k < outSize; k++) {
      const targetVal = outSize === 1 ? sample.target : k === Math.round(sample.target) ? 1 : 0;
      const err = outA[k] - targetVal;
      sampleSqErr += 0.5 * err * err;
    }
    totalSqErr += sampleSqErr / outSize;
  }
  return totalSqErr / dataset.length;
}

function fmtSigned(n, digits = 3) {
  const v = Number(n) || 0;
  return v < 0 ? `(${v.toFixed(digits)})` : v.toFixed(digits);
}

/**
 * Performs 1 sample forward + backward pass, capturing every neuron delta,
 * gradient, bias update, and weight update before/after mutating network weights.
 */
export function stepMLPSample(
  network,
  sample,
  learningRate = 0.5,
  hiddenActivation = 'sigmoid',
  sampleIndex = 0
) {
  const { layerSizes, weights, biases } = network;
  const numWeightLayers = weights.length;
  const totalLayers = layerSizes.length;
  const { zs, activations } = forwardMLP(network, sample.inputs, hiddenActivation);

  const outA = activations[activations.length - 1];
  const outZ = zs[zs.length - 1];
  const outSize = outA.length;

  const targets = [];
  for (let k = 0; k < outSize; k++) {
    targets.push(outSize === 1 ? sample.target : k === Math.round(sample.target) ? 1 : 0);
  }

  // Snapshot weights BEFORE mutation so backward layer trace matches exact pre-update math
  const oldWeightsByLayer = weights.map((layerW) => layerW.map((row) => [...row]));
  const oldBiasesByLayer = biases.map((layerB) => [...layerB]);

  const deltasByWeightLayer = new Array(numWeightLayers);
  const gradsByWeightLayer = new Array(numWeightLayers);
  const layerMetaMap = new Array(numWeightLayers);

  // Output layer backward step (l = numWeightLayers - 1)
  const outLayerIdx = numWeightLayers - 1;
  const outDeltas = [];
  const outNeuronGradients = [];
  let sampleSqErr = 0;

  for (let k = 0; k < outSize; k++) {
    const err = outA[k] - targets[k];
    sampleSqErr += 0.5 * err * err;
    const daDz = activateDeriv('sigmoid', outZ[k], outA[k]);
    const delta = err * daDz;
    const oldBias = oldBiasesByLayer[outLayerIdx][k];
    const db = -learningRate * delta;
    const newBias = oldBias + db;

    outDeltas.push(delta);
    outNeuronGradients.push({
      neuronIdx: k,
      neuronLabel: neuronName(totalLayers - 1, k, totalLayers),
      z: outZ[k],
      a: outA[k],
      actType: 'sigmoid',
      dE_da: err,
      dE_daExpr: `${outA[k].toFixed(3)} − ${targets[k]} = ${err.toFixed(3)}`,
      da_dz: daDz,
      delta,
      oldBias,
      db,
      newBias
    });
  }
  deltasByWeightLayer[outLayerIdx] = outDeltas;
  layerMetaMap[outLayerIdx] = {
    weightLayerIdx: outLayerIdx,
    targetLayerIdx: totalLayers - 1,
    layerLabel: 'Output Layer',
    fromLayerLabel: hiddenLayersLabel(outLayerIdx, totalLayers),
    neuronGradients: outNeuronGradients
  };

  // Hidden layers backward steps (l = numWeightLayers - 2 down to 0)
  for (let l = numWeightLayers - 2; l >= 0; l--) {
    const nextW = oldWeightsByLayer[l + 1];
    const nextDelta = deltasByWeightLayer[l + 1];
    const currZ = zs[l + 1];
    const currA = activations[l + 1];
    const layerDeltas = [];
    const neuronGradients = [];

    for (let i = 0; i < currA.length; i++) {
      let weightedErr = 0;
      const exprTerms = [];
      for (let j = 0; j < nextDelta.length; j++) {
        weightedErr += nextW[j][i] * nextDelta[j];
        exprTerms.push(`${fmtSigned(nextDelta[j])}×${fmtSigned(nextW[j][i])}`);
      }
      const daDz = activateDeriv(hiddenActivation, currZ[i], currA[i]);
      const delta = weightedErr * daDz;
      const oldBias = oldBiasesByLayer[l][i];
      const db = -learningRate * delta;
      const newBias = oldBias + db;

      const joinedExpr =
        exprTerms.length <= 3
          ? exprTerms.join(' + ')
          : `${exprTerms.slice(0, 2).join(' + ')} + ... (${exprTerms.length} terms)`;

      layerDeltas.push(delta);
      neuronGradients.push({
        neuronIdx: i,
        neuronLabel: neuronName(l + 1, i, totalLayers),
        z: currZ[i],
        a: currA[i],
        actType: hiddenActivation,
        dE_da: weightedErr,
        dE_daExpr: `${joinedExpr} = ${weightedErr.toFixed(3)}`,
        da_dz: daDz,
        delta,
        oldBias,
        db,
        newBias
      });
    }

    deltasByWeightLayer[l] = layerDeltas;
    layerMetaMap[l] = {
      weightLayerIdx: l,
      targetLayerIdx: l + 1,
      layerLabel: `Hidden Layer ${l + 1}`,
      fromLayerLabel: l === 0 ? 'Input Layer' : `Hidden Layer ${l}`,
      neuronGradients
    };
  }

  // Compute every weight gradient and apply weight & bias updates
  let sampleMaxDelta = 0;
  for (let l = 0; l < numWeightLayers; l++) {
    const prevA = activations[l];
    const d = deltasByWeightLayer[l];
    const layerGrads = [];
    const weightUpdates = [];

    for (let j = 0; j < weights[l].length; j++) {
      const rowGrads = [];
      biases[l][j] = oldBiasesByLayer[l][j] - learningRate * d[j];

      for (let i = 0; i < prevA.length; i++) {
        const grad = d[j] * prevA[i];
        const deltaW = -learningRate * grad;
        const oldW = oldWeightsByLayer[l][j][i];
        const newW = oldW + deltaW;
        weights[l][j][i] = newW;
        rowGrads.push(grad);
        if (Math.abs(deltaW) > sampleMaxDelta) sampleMaxDelta = Math.abs(deltaW);

        const fromLabel = neuronName(l, i, totalLayers);
        const toLabel = neuronName(l + 1, j, totalLayers);
        const weightSeq = getWeightSeqNumber(layerSizes, l, i, j);
        const weightName = `w${weightSeq}`;
        weightUpdates.push({
          fromIdx: i,
          toIdx: j,
          fromLabel,
          toLabel,
          weightSeq,
          weightName,
          weightLabel: `w${weightSeq} (${fromLabel}→${toLabel})`,
          prevA: prevA[i],
          delta: d[j],
          grad,
          oldW,
          deltaW,
          newW
        });
      }
      layerGrads.push(rowGrads);
    }

    gradsByWeightLayer[l] = layerGrads;
    layerMetaMap[l].weightUpdates = weightUpdates;
  }

  const newWeightsByLayer = weights.map((layerW) => layerW.map((row) => [...row]));
  const backwardLayers = [];
  for (let l = numWeightLayers - 1; l >= 0; l--) {
    backwardLayers.push({
      ...layerMetaMap[l],
      backwardStepNumber: numWeightLayers - l
    });
  }

  const sampleLoss = sampleSqErr / outSize;

  return {
    sampleLoss,
    trace: {
      sampleIndex,
      rawInputs: sample.inputs,
      expandedInputs: activations[0],
      inputs: activations[0],
      target: sample.target,
      targets,
      output: outA[0],
      outputs: outA,
      loss: sampleLoss,
      sampleError: sampleSqErr,
      learningRate,
      hiddenActivation,
      activations,
      zs,
      deltasByWeightLayer,
      gradsByWeightLayer,
      oldWeightsByLayer,
      newWeightsByLayer,
      backwardLayers,
      maxDelta: sampleMaxDelta
    }
  };
}

function hiddenLayersLabel(weightLayerIdx, totalLayers) {
  if (weightLayerIdx === 0) return 'Input Layer';
  if (weightLayerIdx >= totalLayers - 1) return 'Output Layer';
  return `Hidden Layer ${weightLayerIdx}`;
}

/**
 * Performs 1 full epoch of SGD backpropagation across the dataset.
 * Returns { mse, lastTrace } where lastTrace captures the full backward gradient breakdown on the final sample.
 */
export function trainMLPEpoch(network, dataset, learningRate = 0.5, hiddenActivation = 'sigmoid') {
  if (!dataset || dataset.length === 0) {
    return { mse: 0, lastTrace: null };
  }

  let totalLoss = 0;
  let lastTrace = null;

  for (let sIdx = 0; sIdx < dataset.length; sIdx++) {
    const res = stepMLPSample(network, dataset[sIdx], learningRate, hiddenActivation, sIdx);
    totalLoss += res.sampleLoss;
    if (sIdx === dataset.length - 1) {
      lastTrace = res.trace;
    }
  }

  return {
    mse: totalLoss / dataset.length,
    lastTrace
  };
}

export function countMLPParameters(layerSizes) {
  let weightsCount = 0;
  let biasesCount = 0;
  for (let l = 0; l < layerSizes.length - 1; l++) {
    weightsCount += layerSizes[l] * layerSizes[l + 1];
    biasesCount += layerSizes[l + 1];
  }
  return {
    weightsCount,
    biasesCount,
    totalParams: weightsCount + biasesCount,
    totalNeurons: layerSizes.reduce((a, b) => a + b, 0)
  };
}
