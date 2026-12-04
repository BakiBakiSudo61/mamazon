import { useEffect, useRef, type RefObject } from 'react';
import { card } from '../../../../shared/scratch/catalog';
import { type Game } from '../../../../shared/scratch/game';
import { AnimatedNumber } from '../../../components/finance/ui/AnimatedNumber';
import { coinBurst, cutIn, flash, popText, prefersReducedMotion, sfx, shake } from '../../../components/finance/fx/casinoFx';

type Award = 'lose' | 'partial' | 'win' | 'big' | 'jackpot';

/** 結果の文字列（「カード名 1,234 G ／ +2 PP・クリティカル」）を読み取る */
function parse(game: Game) {
  const match = /^(.*) ([\d,]+) G ／ \+(\d+) PP(・クリティカル)?$/.exec(game.result);
  if (!match || !game.lastId) return null;
  const won = Number(match[2].replaceAll(',', ''));
  const id = game.lastId;
  const stake = card(id).cost;
  const ratio = stake > 0 ? won / stake : won > 0 ? 1 : 0;
  const award: Award = won === 0 ? 'lose'
    : (id === 'jackpot' && ratio >= 1) || (id === 'devil') || ratio >= 10 ? 'jackpot'
    : ratio >= 3 ? 'big'
    : ratio >= 1 || id === 'rescue' ? 'win'
    : 'partial';
  return { name: match[1], won, points: Number(match[3]), critical: !!match[4], ratio, award };
}

const titles: Record<Award, string> = {
  lose: 'ハズレ', partial: '一部払い戻し', win: '当たり', big: '大当たり', jackpot: '超大当たり',
};

/** 手削りの結果プレート。新しく確定した瞬間だけ、配当の大きさに応じた演出を出す。 */
export function Payout({ game, panel }: { game: Game; panel: RefObject<HTMLElement | null> }) {
  const previous = useRef(game.ticket);
  const plate = useRef<HTMLDivElement>(null);
  const result = parse(game);

  // 初回の当たりでロゴが遅れて出ないよう、カットイン画像を先に読み込んでおく
  useEffect(() => {
    for (const name of ['win', 'big-win', 'jackpot']) new Image().src = `/scratch/cutins/${name}.webp`;
  }, []);

  useEffect(() => {
    const played = previous.current;
    previous.current = game.ticket;
    if (!played || game.ticket || !result || played.id !== game.lastId) return;
    const target = panel.current ?? plate.current;
    if (!target) return;
    const amount = `+${result.won.toLocaleString('ja-JP')} G`;
    if (prefersReducedMotion()) {
      sfx(result.award === 'lose' ? 'bad' : 'coin');
      return;
    }
    switch (result.award) {
      case 'lose':
        shake(target, 4, 260);
        sfx('bad');
        break;
      case 'partial':
        popText(target, amount, { size: 20 });
        sfx('chime');
        break;
      case 'win':
        coinBurst(target, 16, { spread: .9 });
        popText(target, amount, { tone: 'good', size: 24 });
        cutIn('当たり', { image: '/scratch/cutins/win.webp', size: 'small', duration: 900 });
        sfx('coin');
        break;
      case 'big':
        flash('#ffe6a6', .35);
        coinBurst(target, 34, { spread: 1.3 });
        popText(target, amount, { tone: 'good', size: 30 });
        cutIn('大当たり', { image: '/scratch/cutins/big-win.webp', sub: `${result.name} ×${trim(result.ratio)}`, duration: 1300 });
        sfx('good');
        break;
      case 'jackpot':
        flash('#fff1c2', .75);
        shake(target.closest('.scratch-desk'), 8, 520);
        coinBurst(target, 64, { spread: 1.8, confetti: true });
        window.setTimeout(() => coinBurst(target, 40, { spread: 1.4, confetti: true }), 380);
        cutIn('JACKPOT', { image: '/scratch/cutins/jackpot.webp', sub: `${result.name} ${amount}`, duration: 2000 });
        sfx('fanfare');
        break;
    }
    if (result.critical && result.won > 0) {
      window.setTimeout(() => popText(plate.current, 'CRITICAL ×2', { tone: 'good', size: 22 }), 260);
    }
  });

  if (!result) return <div className="scratch-result" ref={plate} hidden />;
  return (
    <div className="scratch-result" ref={plate} data-award={result.award}>
      <div className="result-head">
        <span className="result-title" role="status">{titles[result.award]}</span>
        <span className="result-card">{result.name}</span>
      </div>
      <strong className="result-amount">
        <AnimatedNumber key={game.result} value={result.won} initialValue={0} duration={result.award === 'jackpot' ? 1600 : 800} prefix="+" suffix=" G" />
      </strong>
      <div className="result-chips">
        {result.won > 0 && <span>×{trim(result.ratio)}</span>}
        <span>+{result.points} PP</span>
        {result.critical && result.won > 0 && <span data-hot="true">クリティカル</span>}
      </div>
    </div>
  );
}

const trim = (ratio: number) => (Math.round(ratio * 100) / 100).toLocaleString('ja-JP');
