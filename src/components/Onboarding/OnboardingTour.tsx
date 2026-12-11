import React, { useCallback, useEffect, useState } from 'react';
import { Sparkles, ChevronLeft, ChevronRight, X, HelpCircle } from 'lucide-react';

interface TourStep {
  title: string;
  description: string;
  highlights: string[];
  targetSelector: string | null;
}

const TOUR_STEPS: TourStep[] = [
  {
    title: '歡迎使用《異食工廠》(Snacktorio) 產線規劃系統',
    description:
      '這是一套免註冊、純遊戲資料驅動的全製程自動化規劃工具，協助您快速算出精確設備台數、電網負載與沙盒模擬驗證。',
    highlights: [
      '精準分數與最簡整數比運算，支援多料理並聯共線省機台',
      '所有玩家都能直接回報問題、貢獻新食材／機器數據或申請成為協作者',
      '之後隨時可在網頁頁尾點擊「新手導覽」重播本介紹',
    ],
    targetSelector: null,
  },
  {
    title: '★ 自由沙盒模擬器',
    description:
      '在無限畫布自由拖曳設備與接線，系統會即時模擬供電負載、欠壓週期稀釋與連續流體分配。',
    highlights: [
      '支援「✨ 產線規劃」一鍵生成單／多道料理完整產線藍圖',
      '內建數位雙生雙關卡體檢，驗證產線零孤島、零斷流、滿載達標',
    ],
    targetSelector: '[data-tour-id="nav-sandbox"]',
  },
  {
    title: '產線平衡計算機',
    description:
      '快速選取一道或多道目標料理與每分鐘目標產量，立即列出各工序所需設備台數與輸送帶分流拓撲。',
    highlights: [
      '自動計算發電熔爐 2:1 / 2:1:1 模組與水／油／虛空泵機超頻階梯',
      '自動提醒生化隔離警示（熾熱配餐、遇熱凝固與過敏原專線）',
    ],
    targetSelector: '[data-tour-id="nav-calculator"]',
  },
  {
    title: '資料工作台（可自主擴充與修正）',
    description:
      '可瀏覽或修改所有終端料理、中間配方、食材屬性與機器數值；您的編輯會即時套用到沙盒與計算機。',
    highlights: [
      '改完並實測沒問題後，工作台頂部會亮起差異橫幅',
      '免 GitHub 帳號即可一鍵提交回官方資料庫（1–10 筆純新增／修改通過驗證後自動上線）',
    ],
    targetSelector: '[data-tour-id="nav-data"]',
  },
  {
    title: '問題回報 · 資料更新 · 協作者申請',
    description:
      '右上角三格快速入口涵蓋所有社群互動：無須登入 GitHub 也能直接參與網站改進。',
    highlights: [
      '問題回報：提交 Bug（可附 Google Drive 截圖／影片連結）、優化建議或新點子',
      '資料更新：檢視自動收錄規範與當前草稿提交狀態',
      '協作者申請：透過私密 Email 通道申請加入倉庫維護團隊',
    ],
    targetSelector: '[data-tour-id="nav-community-group"]',
  },
];

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface OnboardingTourProps {
  open: boolean;
  onClose: () => void;
}

export const OnboardingTour: React.FC<OnboardingTourProps> = ({ open, onClose }) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<RectBox | null>(null);
  const [viewport, setViewport] = useState<{ w: number; h: number }>({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  });

  const step = TOUR_STEPS[stepIndex];
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  const measureTarget = useCallback(() => {
    if (!open) return;
    setViewport({ w: window.innerWidth, h: window.innerHeight });

    const selector = TOUR_STEPS[stepIndex]?.targetSelector;
    if (!selector) {
      setTargetRect(null);
      return;
    }

    const el = document.querySelector(selector);
    if (!el) {
      setTargetRect(null);
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      setTargetRect(null);
      return;
    }

    setTargetRect({
      top: Math.max(4, rect.top - 6),
      left: Math.max(4, rect.left - 6),
      width: rect.width + 12,
      height: rect.height + 12,
    });
  }, [open, stepIndex]);

  useEffect(() => {
    if (open) {
      setStepIndex(0);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    measureTarget();
    const timer = window.setTimeout(measureTarget, 80);
    window.addEventListener('resize', measureTarget);
    window.addEventListener('scroll', measureTarget, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', measureTarget);
      window.removeEventListener('scroll', measureTarget, true);
    };
  }, [open, stepIndex, measureTarget]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        if (stepIndex < TOUR_STEPS.length - 1) setStepIndex(i => i + 1);
      } else if (e.key === 'ArrowLeft') {
        if (stepIndex > 0) setStepIndex(i => i - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, stepIndex, onClose]);

  if (!open) return null;

  const cardWidth = Math.min(440, viewport.w - 32);
  const useAnchoredCard = Boolean(targetRect && viewport.w >= 640);

  let cardStyle: React.CSSProperties;
  if (useAnchoredCard && targetRect) {
    const preferredTop = targetRect.top + targetRect.height + 16;
    const fitsBelow = preferredTop + 290 < viewport.h;
    const top = fitsBelow ? preferredTop : Math.max(16, viewport.h - 320);
    const maxLeft = Math.max(16, viewport.w - cardWidth - 16);
    const left = Math.min(Math.max(16, targetRect.left + targetRect.width / 2 - cardWidth / 2), maxLeft);
    cardStyle = { top, left, width: cardWidth };
  } else {
    cardStyle = {
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
      width: cardWidth,
    };
  }

  return (
    <div
      className="fixed inset-0 z-[70]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-tour-title"
    >
      {/* 背景遮罩（無目標元素時覆蓋整面；有目標元素時以聚光燈 box-shadow 留出亮區） */}
      {!targetRect ? (
        <div
          className="fixed inset-0 bg-slate-950/80 backdrop-blur-[2px]"
          onClick={onClose}
        />
      ) : (
        <>
          <div className="fixed inset-0 bg-transparent" onClick={onClose} />
          <div
            className="fixed rounded-2xl border-2 border-amber-400 pointer-events-none transition-all duration-200"
            style={{
              top: targetRect.top,
              left: targetRect.left,
              width: targetRect.width,
              height: targetRect.height,
              boxShadow: '0 0 0 9999px rgba(2, 6, 23, 0.78), 0 0 24px rgba(245, 158, 11, 0.45)',
            }}
          />
        </>
      )}

      {/* 導覽卡片 */}
      <div
        style={cardStyle}
        className="fixed z-[71] bg-[#0d161c] border border-amber-500/45 rounded-2xl shadow-2xl p-5 text-slate-200 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 shrink-0">
              {stepIndex === 0 ? <Sparkles className="w-4 h-4" /> : <HelpCircle className="w-4 h-4" />}
            </div>
            <div>
              <div className="text-[11px] font-mono font-bold text-amber-400">
                新手介紹導覽 · {stepIndex + 1} / {TOUR_STEPS.length}
              </div>
              <h3 id="onboarding-tour-title" className="text-sm sm:text-base font-bold text-slate-100">
                {step.title}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-200 p-1 rounded-lg hover:bg-slate-800/70 transition-colors"
            title="略過導覽 (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">{step.description}</p>

        <ul className="space-y-1.5 bg-slate-950/80 border border-slate-800 rounded-xl p-3 text-xs text-slate-300">
          {step.highlights.map((item, idx) => (
            <li key={idx} className="flex items-start space-x-2">
              <span className="text-amber-400 font-bold shrink-0">•</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <div className="flex items-center justify-between pt-2 border-t border-slate-800">
          <div className="flex items-center space-x-1.5">
            {TOUR_STEPS.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setStepIndex(idx)}
                aria-label={`跳至第 ${idx + 1} 步`}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIndex ? 'w-5 bg-amber-400' : 'w-1.5 bg-slate-700 hover:bg-slate-500'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 py-1.5 rounded-lg text-xs text-slate-400 hover:text-slate-200 transition-colors"
            >
              略過
            </button>
            {stepIndex > 0 && (
              <button
                type="button"
                onClick={() => setStepIndex(i => i - 1)}
                className="flex items-center space-x-1 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>上一步</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  onClose();
                } else {
                  setStepIndex(i => i + 1);
                }
              }}
              className="flex items-center space-x-1 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-xs font-bold shadow-md transition-all"
            >
              <span>{isLast ? '開始使用' : '下一步'}</span>
              {!isLast && <ChevronRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
