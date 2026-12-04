import type { CardId } from '../../../../shared/scratch/catalog';

/**
 * 銀箔の下に印刷されている面。サーバーの face（文字列の配列）をカードごとの盤面に描き分ける。
 * settled は結果が確定した状態で、当たりマスを光らせる。
 */
const medals: Record<string, [string, string]> = {
  '♣': ['clover', 'クローバー'],
  '★': ['star', '星'],
  '♦': ['diamond', 'ダイヤ'],
};
const bingoLines = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6],
];
const numerals = ['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ'];
const digits = (text: string) => Number(text.replace(/[^\d]/g, '') || 0);
const fmt = (n: number) => n.toLocaleString('ja-JP');

export function Face({ id, face, settled }: { id: CardId; face: string[]; settled: boolean }) {
  switch (id) {
    case 'lucky': {
      const win = face.length === 3 && face.every((value) => value === face[0]);
      return (
        <div className="face face-lucky" data-win={settled && win}>
          {face.map((value, index) => {
            const medal = medals[value];
            return medal
              ? <img key={index} className="face-medal" src={`/scratch/playfields/${medal[0]}.webp`} alt={medal[1]} />
              : <b key={index}>{value}</b>;
          })}
        </div>
      );
    }
    case 'hunt': {
      const target = digits(face[0] ?? '');
      const entries = face.slice(1).map((value) => {
        const [number, prize] = value.split('／');
        return { number: digits(number), prize: digits(prize) };
      });
      return (
        <div className="face face-hunt" data-settled={settled}>
          <div className="hunt-target">
            <small>当選番号</small>
            <img className="hunt-ball" src={`/scratch/balls/${target}.webp`} alt={String(target)} />
          </div>
          <ol className="hunt-picks" aria-label="あなたの番号">
            {entries.map(({ number, prize }, index) => {
              const hit = number === target;
              return (
                <li key={index} data-hit={settled && hit} aria-label={`${number}番 ${fmt(prize)} G${hit ? ' 的中' : ''}`}>
                  <img className="hunt-number" src={`/scratch/balls/${number}.webp`} alt="" />
                  <span className="hunt-prize">{fmt(prize)} G</span>
                  {settled && hit && <em>的中</em>}
                </li>
              );
            })}
          </ol>
        </div>
      );
    }
    case 'boost': {
      const base = digits(face[0] ?? '');
      const mult = digits(face[1] ?? '');
      return (
        <div className="face face-boost" data-win={settled && base > 0}>
          <span className="boost-plate"><small>賞金</small><b>{fmt(base)} G</b></span>
          <span className="boost-op" aria-hidden="true">×</span>
          <span className="boost-plate" data-hot={mult >= 5}><small>倍率</small><b>×{mult}</b></span>
          <span className="boost-op" aria-hidden="true">=</span>
          <span className="boost-plate boost-total"><small>獲得</small><b>{fmt(base * mult)} G</b></span>
        </div>
      );
    }
    case 'bingo': {
      const marks = face.map((value) => value === '●');
      const winning = new Set(bingoLines.filter((line) => line.every((i) => marks[i])).flat());
      const count = bingoLines.filter((line) => line.every((i) => marks[i])).length;
      return (
        <div className="face face-bingo" data-settled={settled}>
          <div className="bingo-grid">
            {marks.map((mark, index) => (
              <span key={index} data-mark={mark} data-line={settled && winning.has(index)}
                aria-label={mark ? '穴あき' : '空き'} />
            ))}
          </div>
          {settled && <strong className="bingo-count">{count ? `${count} LINE` : 'NO LINE'}</strong>}
        </div>
      );
    }
    case 'monty': {
      const winner = face.length === 1 ? digits(face[0]) - 1 : -1;
      return (
        <div className="face face-doors">
          {numerals.slice(0, 3).map((numeral, index) => (
            <span key={index} className="door" data-win={winner === index}>
              {numeral}{winner === index && <em>当たり</em>}
            </span>
          ))}
        </div>
      );
    }
    case 'roulette':
      return face.length === 1
        ? <Stamp tone={face[0] === 'ドクロ' ? 'bad' : 'good'} text={face[0] === 'ドクロ' ? '☠ ドクロ' : '利確'} />
        : (
          <div className="face face-chambers">
            {face.map((value) => <span key={value} className="chamber">{value}</span>)}
          </div>
        );
    case 'shot':
      return <Stamp tone={face[0] === '当たり' ? 'good' : 'bad'} text={face[0] === '当たり' ? '当たり ×2' : 'ハズレ'} />;
    case 'devil':
      return <Stamp tone={face[0] === '当たり' ? 'gold' : 'bad'} text={face[0] === '当たり' ? '資産 ×5' : '全額没収'} />;
    case 'jackpot':
      return <Stamp tone={face[0] === 'JACKPOT' ? 'gold' : 'plain'} text={face[0] === 'JACKPOT' ? 'JACKPOT' : face[0] === '？' ? '？' : '×0.2'} />;
    case 'blackjack': {
      const count = digits(face[0] ?? '');
      if (!count) return <Stamp tone="plain" text="？" />;
      const tone = count > 21 ? 'bad' : count === 21 ? 'gold' : count >= 17 ? 'good' : 'plain';
      return (
        <div className="face face-count" data-tone={tone}>
          <b>{count}</b><small>/ 21</small>
          <span>{count > 21 ? 'バースト' : count === 21 ? 'ブラックジャック' : count >= 17 ? '利確できます' : `あと ${21 - count}`}</span>
        </div>
      );
    }
    case 'double':
      return face[0] === 'ハズレ' ? <Stamp tone="bad" text="ハズレ" />
        : face[0] === '利確' ? <Stamp tone="good" text="利確" />
        : face[0] === '？' ? <Stamp tone="plain" text="？" />
        : <Stamp tone="gold" text={face[0]} sub="ダブルアップ成功" />;
    case 'chain':
      return <Stamp tone="good" text={`CHAIN ${face[0]}`} sub="継続するとさらに +0.4倍" />;
    case 'clock':
      return <Stamp tone="gold" text="30秒 加速" sub="90%払い戻し・自動機が2倍速" />;
    case 'speed':
      return face[0]?.startsWith('×') ? <Stamp tone="good" text={face[0]} sub="スピード達成" />
        : face[0] === 'FINISH' || !face[0] ? <Stamp tone="good" text="FINISH" />
        : <Stamp tone="bad" text={face[0]} />;
    case 'area':
      return face[0] === 'STOP' ? <Stamp tone="bad" text="STOP" />
        : face[0] === '爆発' ? <Stamp tone="bad" text="爆発" sub={face[1] ? `爆発ライン ${face[1]}` : undefined} />
        : <Stamp tone="good" text={`削った面積 ${face[0]}`} sub={face[1] ? `爆発ライン ${face[1]}` : undefined} />;
    case 'rescue':
      return <Stamp tone="plain" text="廃止" />;
  }
}

function Stamp({ text, sub, tone }: { text: string; sub?: string; tone: 'good' | 'bad' | 'gold' | 'plain' }) {
  return (
    <div className="face face-stamp" data-tone={tone}>
      <b>{text}</b>
      {sub && <small>{sub}</small>}
    </div>
  );
}
