import React from 'react';
import { BookOpen, X, Sparkles, Wind, ShieldAlert, Heart } from 'lucide-react';

interface GuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const GuideModal: React.FC<GuideModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs">
      <div className="relative w-full max-w-xl bg-neutral-900 border-2 border-neutral-700 rounded-xl p-6 text-neutral-100 shadow-2xl font-mono text-sm max-h-[88vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-neutral-800 pb-3 mb-4">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-amber-400" />
            <h2 className="font-['Press_Start_2P',monospace] text-xs text-amber-400 tracking-wider">
              BLOWBOT 玩法指南
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-neutral-400 hover:text-white rounded-lg hover:bg-neutral-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Core Mechanic Feature Note */}
        <div className="p-3.5 bg-amber-950/30 border border-amber-800/50 rounded-lg text-amber-200/90 text-xs mb-5 leading-relaxed">
          <b>⚙ 故事：齒輪島的鼓風小機</b><br />
          齒輪島上的老風車「鏽風車巨人」故障失控，把島上的機械小生物都變得暴躁。清潔用的小機器人 BLOWBOT 帶著噴嘴與頭頂螺旋槳出發：把敵人吸進去、壓成廢鐵方塊射出去，找回能讓風車停下來的「傳送齒輪」！
        </div>

        {/* Moves Breakdown */}
        <div className="space-y-4">
          <div className="p-3 bg-neutral-800/50 rounded-lg border border-neutral-700/60">
            <div className="flex items-center gap-2 font-bold text-emerald-400 mb-1">
              <Wind className="w-4 h-4" />
              1. 噴嘴吸入 (Inhale)
            </div>
            <p className="text-xs text-neutral-300 leading-normal">
              長按 <span className="bg-neutral-700 px-1.5 py-0.5 rounded text-white font-bold">X</span> 或 <span className="bg-neutral-700 px-1.5 py-0.5 rounded text-white font-bold">J</span>（或實體 B 鍵）。小機的噴嘴會張開成漏斗產生強力吸力，把面前的敵人或螺帽吸進機身。
            </p>
          </div>

          <div className="p-3 bg-neutral-800/50 rounded-lg border border-neutral-700/60">
            <div className="flex items-center gap-2 font-bold text-amber-300 mb-1">
              <Sparkles className="w-4 h-4" />
              2. 滿載狀態 (Tank Full) & 發射廢鐵方塊 (Scrap Shot)
            </div>
            <p className="text-xs text-neutral-300 leading-normal">
              吸滿東西時，機身會撐大、儲存槽亮起，行動變慢且無法飛行。再次按下 <span className="bg-neutral-700 px-1.5 py-0.5 rounded text-white font-bold">X</span> / <span className="bg-neutral-700 px-1.5 py-0.5 rounded text-white font-bold">J</span> 即可射出<b>高威力穿透廢鐵方塊</b>，能一口氣擊碎木箱與多名敵人！
            </p>
          </div>

          <div className="p-3 bg-neutral-800/50 rounded-lg border border-neutral-700/60">
            <div className="flex items-center gap-2 font-bold text-pink-400 mb-1">
              <Heart className="w-4 h-4" />
              3. 回收成能源 (Recycle)
            </div>
            <p className="text-xs text-neutral-300 leading-normal">
              滿載時按下方向鍵 <span className="bg-neutral-700 px-1.5 py-0.5 rounded text-white font-bold">↓</span> 或 <span className="bg-neutral-700 px-1.5 py-0.5 rounded text-white font-bold">S</span>，小機會把吸入的東西回收成能源，獲得額外分數並回復 1 點 HP！
            </p>
          </div>

          <div className="p-3 bg-neutral-800/50 rounded-lg border border-neutral-700/60">
            <div className="flex items-center gap-2 font-bold text-sky-400 mb-1">
              <Wind className="w-4 h-4" />
              4. 螺旋槳飛行 (Propeller) & 蒸氣彈 (Steam Puff)
            </div>
            <p className="text-xs text-neutral-300 leading-normal">
              跳躍至半空中後，再次按下跳躍鍵（<span className="bg-neutral-700 px-1.5 py-0.5 rounded text-white font-bold">Space</span> / <span className="bg-neutral-700 px-1.5 py-0.5 rounded text-white font-bold">W</span> / <span className="bg-neutral-700 px-1.5 py-0.5 rounded text-white font-bold">↑</span> 或 A 鍵），小機會展開頭頂螺旋槳浮空，可以一直飛！在空中按下吸入鍵會噴出<b>「蒸氣彈」</b>擊退小怪並結束飛行。
            </p>
          </div>

          <div className="p-3 bg-neutral-800/50 rounded-lg border border-neutral-700/60">
            <div className="flex items-center gap-2 font-bold text-red-400 mb-1">
              <ShieldAlert className="w-4 h-4" />
              5. Boss「鏽風車巨人」Rust Mill 攻略
            </div>
            <p className="text-xs text-neutral-300 leading-normal">
              走到關卡盡頭會遇見失控的鏽風車巨人。它會從排氣口噴出強風，並震動塔身掉落螺帽。<b>吸入掉在地上的螺帽</b>，再朝塔身射出廢鐵方塊，命中 3~4 次就能讓風車停下來，取回傳送齒輪！
            </p>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-md text-xs font-semibold transition-colors"
          >
            瞭解，開始冒險！
          </button>
        </div>
      </div>
    </div>
  );
};
