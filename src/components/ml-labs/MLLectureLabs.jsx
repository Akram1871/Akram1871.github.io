import React, { useState, useEffect } from 'react';
import {
  Cpu,
  Network,
  Grid,
  Layers,
  Maximize2,
  Minimize2,
  BrainCircuit
} from 'lucide-react';
import PerceptronLab from './PerceptronLab';
import MLPLab from './MLPLab';
import ConvolutionLab from './ConvolutionLab';
import CNNExplainerLab from './CNNExplainerLab';
import './MLLabs.css';

const LAB_TABS = [
  {
    id: 'perceptron',
    title: 'Single-Layer Perceptron',
    badge: 'Linear Boundary & Step/Sigmoid/ReLU',
    icon: Cpu
  },
  {
    id: 'mlp',
    title: 'Multi-Layer Perceptron (MLP)',
    badge: 'Real Backpropagation & XOR Boundary',
    icon: Network
  },
  {
    id: 'convolution',
    title: 'Convolution & Pooling Lab',
    badge: 'Sliding Receptive Field & Editable Kernel',
    icon: Grid
  },
  {
    id: 'cnn-explainer',
    title: 'CNN Architecture Explorer',
    badge: 'CNN Explainer Flow + Detail Inspector',
    icon: Layers
  }
];

export default function MLLectureLabs() {
  const [activeTab, setActiveTab] = useState('cnn-explainer');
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

  return (
    <div className={`ml-lab-studio ${isFullscreen ? 'is-fullscreen' : ''}`}>
      <div className="ml-studio-topbar">
        <div className="ml-studio-heading-group">
          <h3 className="ml-studio-title">
            <BrainCircuit size={20} style={{ color: 'var(--color-primary)' }} />
            Interactive Neural Network & CNN Visualization Studio
          </h3>
          <p className="ml-studio-subtitle">
            Customize architectures, draw inputs, edit kernels, and step through real-time mathematical operations during lectures or self-study.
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

      {/* 4 Interactive Lecture Lab Tabs */}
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
              className={`ml-lab-tab-btn ${isActive ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <IconComp size={18} className="ml-lab-tab-icon" />
              <div className="ml-lab-tab-text">
                <span className="ml-lab-tab-title">{tab.title}</span>
                <span className="ml-lab-tab-badge">{tab.badge}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Interactive Lab */}
      <div>
        {activeTab === 'perceptron' && <PerceptronLab />}
        {activeTab === 'mlp' && <MLPLab />}
        {activeTab === 'convolution' && <ConvolutionLab />}
        {activeTab === 'cnn-explainer' && <CNNExplainerLab />}
      </div>
    </div>
  );
}
