import React, { useState, useEffect } from 'react';
import {
  Cpu,
  Network,
  Grid,
  Layers,
  RefreshCw,
  GitBranch,
  Maximize2,
  Minimize2,
  BrainCircuit,
  Lightbulb
} from 'lucide-react';
import PerceptronLab from './PerceptronLab';
import MLPLab from './MLPLab';
import ConvolutionLab from './ConvolutionLab';
import CNNExplainerLab from './CNNExplainerLab';
import RNNLab from './RNNLab';
import LSTMLab from './LSTMLab';
import './MLLabs.css';

const LAB_TABS = [
  {
    id: 'perceptron',
    title: 'Single-Layer Perceptron',
    week: 'Week 10',
    badge: 'Linear Boundary & Step/Sigmoid/ReLU',
    accent: '#059669',
    guide: 'Adjust learning rate α, edit truth-table rows, and step sample-by-sample to watch the linear boundary shift.',
    icon: Cpu
  },
  {
    id: 'mlp',
    title: 'Multi-Layer Perceptron (MLP)',
    week: 'Week 11',
    badge: 'Real Backprop Flow & XOR Boundary',
    accent: '#7c3aed',
    guide: 'Switch to Backward Gradient Flow or click any dataset row to inspect every weight and bias derivative.',
    icon: Network
  },
  {
    id: 'convolution',
    title: 'Convolution & Pooling Lab',
    week: 'Week 12',
    badge: 'Sliding Receptive Field & Kernel',
    accent: '#0284c7',
    guide: 'Draw on the input grid, edit any kernel cell live, and click output pixels to trace exact multiply-accumulate math.',
    icon: Grid
  },
  {
    id: 'cnn-explainer',
    title: 'CNN Architecture Explorer',
    week: 'Week 12',
    badge: 'CNN Explainer Flow + Inspector',
    accent: '#2563eb',
    guide: 'Click any Conv, ReLU, or Pool feature map to open the aligned receptive-field inspector and edit weights live.',
    icon: Layers
  },
  {
    id: 'rnn',
    title: 'Vanilla RNN & BPTT',
    week: 'Week 13',
    badge: 'Unrolled/Rolled + Vanishing Gradients',
    accent: '#d97706',
    guide: 'Toggle Unrolled vs. Rolled views, drag w₂ across |w₂|<1 and |w₂|>1, and inspect T−1 recurrent BPTT terms.',
    icon: RefreshCw
  },
  {
    id: 'lstm',
    title: 'LSTM Cell Explorer',
    week: 'Week 13',
    badge: 'Gates, Worked Example & Prob. 1',
    accent: '#e11d48',
    guide: 'Click any gate or run the Walkthrough to trace Cₜ₋₁ → Cₜ and hₜ₋₁ → hₜ, then use "Next Step" to check Problem 1.',
    icon: GitBranch
  }
];

export default function MLLectureLabs() {
  const [activeTab, setActiveTab] = useState('lstm');
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  useEffect(() => {
    if (!isFullscreen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isFullscreen]);

  const currentTabMeta = LAB_TABS.find((t) => t.id === activeTab) || LAB_TABS[0];

  return (
    <div className={`ml-lab-studio ${isFullscreen ? 'is-fullscreen' : ''}`}>
      <div className="ml-studio-topbar">
        <div className="ml-studio-heading-group">
          <h3 className="ml-studio-title">
            <BrainCircuit size={22} style={{ color: 'var(--color-primary)' }} />
            Interactive Deep Learning &amp; Neural Network Visualization Studio
          </h3>
          <p className="ml-studio-subtitle">
            Covers Feedforward (Perceptron, MLP), Convolutional (Conv/CNN), and Sequential (Vanilla RNN, BPTT &amp; LSTM) lecture topics with live step-by-step math.
          </p>
        </div>

        <button
          type="button"
          className="ml-fullscreen-btn"
          onClick={() => setIsFullscreen((f) => !f)}
          title={isFullscreen ? 'Exit Fullscreen (Esc)' : 'Expand to Classroom Fullscreen Mode'}
        >
          {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          {isFullscreen ? 'Exit Fullscreen' : 'Classroom Fullscreen'}
        </button>
      </div>

      {/* 6 Interactive Lecture Lab Tabs (3x2 Grid) */}
      <div className="ml-lab-tabs" role="tablist" aria-label="ML Lecture Illustration Labs">
        {LAB_TABS.map((tab) => {
          const IconComp = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              style={{ '--tab-accent': tab.accent }}
              className={`ml-lab-tab-btn ${isActive ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <span className="ml-lab-tab-icon-box">
                <IconComp size={18} />
              </span>
              <div className="ml-lab-tab-text">
                <div className="ml-lab-tab-title-row">
                  <span className="ml-lab-tab-title">{tab.title}</span>
                  <span className="ml-lab-week-tag">{tab.week}</span>
                </div>
                <span className="ml-lab-tab-badge">{tab.badge}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Quick Guide Strip */}
      <div
        className="ml-quick-guide"
        style={{ '--tab-accent': currentTabMeta.accent }}
      >
        <Lightbulb size={15} style={{ color: currentTabMeta.accent, flexShrink: 0 }} />
        <span>
          <strong>Quick Guide:</strong> {currentTabMeta.guide}
        </span>
      </div>

      {/* Active Interactive Lab */}
      <div>
        {activeTab === 'perceptron' && <PerceptronLab />}
        {activeTab === 'mlp' && <MLPLab />}
        {activeTab === 'convolution' && <ConvolutionLab />}
        {activeTab === 'cnn-explainer' && <CNNExplainerLab />}
        {activeTab === 'rnn' && <RNNLab />}
        {activeTab === 'lstm' && <LSTMLab />}
      </div>
    </div>
  );
}
