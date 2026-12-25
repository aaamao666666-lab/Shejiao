import { Component, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Prevent browser auto-translate / Chrome iOS DOM wrappers from crashing React reconciliation
if (typeof Node !== 'undefined' && Node.prototype) {
  const originalRemoveChild = Node.prototype.removeChild;
  Node.prototype.removeChild = function <T extends Node>(child: T): T {
    if (child && child.parentNode !== this) {
      return child;
    }
    return originalRemoveChild.call(this, child) as T;
  };
  const originalInsertBefore = Node.prototype.insertBefore;
  Node.prototype.insertBefore = function <T extends Node>(
    newNode: T,
    referenceNode: Node | null
  ): T {
    if (referenceNode && referenceNode.parentNode !== this) {
      return newNode;
    }
    return originalInsertBefore.call(this, newNode, referenceNode) as T;
  };
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class RootErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App error boundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8F7F4] text-[#171614] flex items-center justify-center p-6">
          <div className="w-full max-w-[380px] rounded-2xl border border-[#E6E1D8] bg-white p-6 text-center space-y-3 shadow-sm">
            <h2 className="text-[18px] font-semibold">页面正在恢复连接</h2>
            <p className="text-[13px] text-[#5C564E]">
              检测到浏览器临时渲染异常，点击下方按钮即可平滑恢复。
            </p>
            <div className="flex items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false })}
                className="h-10 px-4 rounded-xl border border-[#D7D1C6] bg-[#F8F7F4] text-[#171614] text-[13px] font-semibold cursor-pointer"
              >
                继续当前页面
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="h-10 px-5 rounded-xl bg-[#171614] text-white text-[13px] font-semibold cursor-pointer"
              >
                重新加载页面
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <RootErrorBoundary>
    <App />
  </RootErrorBoundary>
);
