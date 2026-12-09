import React from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';

interface ErrorBoundaryProps {
  tabName?: string;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/**
 * 局部錯誤邊界：單一分頁發生渲染例外時不會整頁白畫面，可就地重試恢復
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || '未知的畫面渲染錯誤',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error(`[ErrorBoundary${this.props.tabName ? `:${this.props.tabName}` : ''}]`, error, info);
  }

  handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="max-w-xl mx-auto my-12 p-6 rounded-2xl bg-[#0e181e] border border-rose-500/40 text-slate-200 shadow-2xl space-y-4">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-100">
                {this.props.tabName ? `「${this.props.tabName}」分頁發生非預期錯誤` : '畫面發生非預期錯誤'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">您的資料庫與沙盒儲存檔未受影響。</p>
            </div>
          </div>

          <pre className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-rose-300 overflow-x-auto whitespace-pre-wrap">
            {this.state.errorMessage}
          </pre>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={this.handleRetry}
              className="flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>重新載入此分頁</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
