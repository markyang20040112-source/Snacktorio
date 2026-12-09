import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Layers, Zap, Users, Droplets } from 'lucide-react';
import type { DishResult } from '../../core/parallelPlanner';
import { ItemIcon } from '../Common/ItemIcon';

interface DishBreakdownPanelProps {
  individualResults: DishResult[];
  totalMainPower: number;
}

/**
 * UI-OPT-3：展開檢視多料理並聯中各道料理的獨立佔比與單獨工序明細
 */
export const DishBreakdownPanel: React.FC<DishBreakdownPanelProps> = ({
  individualResults,
  totalMainPower,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [expandedDishId, setExpandedDishId] = useState<string | null>(null);

  const validResults = individualResults.filter(r => r.calc !== null);
  if (validResults.length === 0) return null;

  const totalIndependentMainPower = validResults.reduce(
    (sum, r) => sum + (r.calc?.powerGrid.mainEquipmentPower || 0) + (r.calc?.baseFeeders.power || 0),
    0
  );
  const denomPower = totalIndependentMainPower > 0 ? totalIndependentMainPower : totalMainPower;

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        className="w-full px-5 py-3.5 flex items-center justify-between text-left bg-[#0d171d] hover:bg-[#111e26] transition-colors"
      >
        <div className="flex items-center space-x-2.5">
          {isOpen ? (
            <ChevronDown className="w-4 h-4 text-amber-400 shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-amber-400 shrink-0" />
          )}
          <Layers className="w-4 h-4 text-cyan-400 shrink-0" />
          <span className="text-sm font-bold text-slate-100">
            展開查看單道料理獨立明細與佔比 ({validResults.length} 道)
          </span>
        </div>
        <span className="text-[11px] text-slate-400 font-mono">
          {isOpen ? '點擊收合' : '檢視各道料理未合併前原始需求與電力佔比'}
        </span>
      </button>

      {isOpen && (
        <div className="p-4 space-y-3 border-t border-slate-800 bg-slate-950/40">
          {validResults.map(item => {
            const calc = item.calc!;
            const dishMainPower = calc.powerGrid.mainEquipmentPower + calc.baseFeeders.power;
            const sharePct = denomPower > 0 ? ((dishMainPower / denomPower) * 100).toFixed(1) : '0.0';
            const dishMachines = calc.processes.reduce((s, p) => s + p.countRounded, 0) + calc.baseFeeders.count;
            const dishGoblins = calc.goblinsBreakdown.mainEquipment + calc.baseFeeders.goblins;
            const isExpanded = expandedDishId === item.id;

            const fluidParts: string[] = [];
            if (calc.fluids.water.demand > 0) fluidParts.push(`水 ${calc.fluids.water.demand} fl/s`);
            if (calc.fluids.oil.demand > 0) fluidParts.push(`油 ${calc.fluids.oil.demand} fl/s`);
            if (calc.fluids.voidFluid.demand > 0) fluidParts.push(`虛空 ${calc.fluids.voidFluid.demand} fl/s`);
            calc.fluids.sauces.forEach(s => fluidParts.push(`${s.name} ${s.rate} fl/s`));

            return (
              <div key={item.id} className="rounded-xl border border-slate-800 bg-slate-900/90 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpandedDishId(isExpanded ? null : item.id)}
                  className="w-full px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-left hover:bg-slate-800/50 transition-colors"
                >
                  <div className="flex items-center space-x-2.5 min-w-0">
                    {isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    )}
                    <ItemIcon name="自動廚師機" size="xs" showBorder={false} />
                    <span className="font-bold text-sm text-slate-100 truncate">{item.dishName}</span>
                    {item.isAutoAdded && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold">
                        自動配餐
                      </span>
                    )}
                    <span className="text-xs font-mono text-amber-300">
                      {item.rateMin} 份/分
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-slate-300">
                    <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-cyan-300">
                      獨立機台 {dishMachines} 台
                    </span>
                    <span className="flex items-center space-x-1 text-amber-300">
                      <Zap className="w-3.5 h-3.5" />
                      <span>{dishMainPower.toFixed(1)} FV/s ({sharePct}%)</span>
                    </span>
                    <span className="flex items-center space-x-1 text-emerald-300">
                      <Users className="w-3.5 h-3.5" />
                      <span>{dishGoblins} 隻</span>
                    </span>
                    {fluidParts.length > 0 && (
                      <span className="flex items-center space-x-1 text-cyan-400 text-[11px]">
                        <Droplets className="w-3 h-3" />
                        <span>{fluidParts.join(' · ')}</span>
                      </span>
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="border-t border-slate-800 overflow-x-auto bg-slate-950/60">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="text-slate-400 border-b border-slate-800 text-[11px]">
                          <th className="py-2 px-3">工序名稱</th>
                          <th className="py-2 px-3">設備</th>
                          <th className="py-2 px-3 text-right">單台產率</th>
                          <th className="py-2 px-3 text-right">獨立需求台數</th>
                          <th className="py-2 px-3 text-right">耗電</th>
                          <th className="py-2 px-3 text-right">妖精</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {calc.processes.map(proc => (
                          <tr key={proc.processName} className="hover:bg-slate-900/60">
                            <td className="py-2 px-3 font-medium text-slate-200">{proc.processName}</td>
                            <td className="py-2 px-3 text-slate-400 font-mono">{proc.machine}</td>
                            <td className="py-2 px-3 text-right font-mono text-slate-300">
                              {proc.baseRateDisplay}/s
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-amber-300">
                              {proc.countRounded} 台
                              <span className="text-[10px] text-slate-500 font-normal ml-1">
                                ({proc.demandRate.toFixed(2)})
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-cyan-300">{proc.power} FV/s</td>
                            <td className="py-2 px-3 text-right font-mono text-emerald-300">{proc.goblins}</td>
                          </tr>
                        ))}
                        {calc.baseFeeders.count > 0 && (
                          <tr className="bg-emerald-950/10">
                            <td className="py-2 px-3 font-medium text-emerald-300">底料收割專線</td>
                            <td className="py-2 px-3 text-slate-400 font-mono">
                              收割機 ({calc.baseFeeders.consumerMachine || '物質操縱機'})
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-slate-300">0.2/s</td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-emerald-300">
                              {calc.baseFeeders.count} 台
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-cyan-300">{calc.baseFeeders.power} FV/s</td>
                            <td className="py-2 px-3 text-right font-mono text-emerald-300">{calc.baseFeeders.goblins}</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
