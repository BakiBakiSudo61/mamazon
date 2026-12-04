import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { card, cards, machineId, threshold, tier, type CardId } from '../../../../shared/scratch/catalog';
import { canBuy, price, type Game, type Lane } from '../../../../shared/scratch/game';
import type { ScratchAction } from '../../../../shared/scratch/actions';
import { coinBurst, prefersReducedMotion, sfx } from '../../../components/finance/fx/casinoFx';
import { frameOf } from './frames';

const fmt = (n: number) => n.toLocaleString('ja-JP');
/** 自動機が券を削る段数 */
const ROWS = 4;
const coinFiles = ['10-yen', '100-yen', '500-yen', 'gold', 'diamond'];
/** 自動機の結果（「カード名 1,234 G ／ +2 PP」）から獲得額を読む */
const wonOf = (result: string) => Number(/ ([\d,]+) (?:円|G) ／/.exec(result)?.[1]?.replaceAll(',', '') ?? 0);

/**
 * 自動削り機1台分。稼働中は、券の上をコインが1段ずつ左右に往復し、通ったところから銀箔がはがれる。
 * 1枚削り終わると、その結果を券の上に浮かべ、当たりなら金貨を飛ばす。
 */
export function AutoLane({
  lane, index, owned, voucher, game, now, send, openUpgrades,
}: {
  lane: Lane;
  index: number;
  owned: boolean;
  voucher: boolean;
  game: Game;
  now: number;
  send: (action: ScratchAction) => void;
  openUpgrades: () => void;
}) {
  const machine = useRef<HTMLDivElement>(null);
  const finished = useRef(lane.next);
  const running = !!lane.ticket;
  const progress = running ? Math.min(1, Math.max(0, (now - lane.start) / Math.max(1, lane.due - lane.start))) : 0;
  const won = wonOf(lane.result);
  const fresh = !!lane.result && now < lane.next + 1800;

  // 新しく1枚削り終わった瞬間だけ、当たりの金貨を飛ばす
  useEffect(() => {
    if (finished.current === lane.next) return;
    finished.current = lane.next;
    if (!lane.result || !won) return;
    sfx('coin');
    if (prefersReducedMotion()) return;
    const id = /^(.*) [\d,]+ (?:円|G) ／/.exec(lane.result)?.[1];
    const theme = frameOf(cards.find((c) => c.name === id)?.id ?? '');
    coinBurst(machine.current, 10, { spread: 0.6, glyphs: theme.glyphs, colors: theme.colors });
  }, [lane.next, lane.result, won]);

  // 券を ROWS 段に分け、コインが1段ずつ左右に往復しながら銀箔をはがしていく
  const sweep = progress * ROWS;
  const row = Math.min(ROWS - 1, Math.floor(sweep));
  const along = Math.min(1, sweep - row);
  const coinX = row % 2 ? 1 - along : along;
  const shown = lane.ticket?.id ?? lane.selected;
  return (
    <div className="scratch-lane" data-owned={owned}>
      <div
        ref={machine}
        className="lane-stage"
        data-running={running}
        aria-hidden="true"
      >
        <div className="lane-ticket" key={lane.ticket?.serial ?? 'idle'}>
          <img src={`/scratch/cards/${shown}.webp`} alt="" />
          {running ? (
            <>
              {Array.from({ length: ROWS }, (_, r) => {
                const scraped = Math.max(0, Math.min(1, sweep - r));
                const left = r % 2 ? 0 : scraped;
                return (
                  <span
                    key={r}
                    className="lane-foil"
                    style={{
                      top: `${(r * 100) / ROWS}%`,
                      height: `${100 / ROWS + 0.5}%`,
                      left: `${left * 100}%`,
                      width: `${(1 - scraped) * 100}%`,
                    }}
                  />
                );
              })}
              <img
                className="lane-coin"
                src={`/scratch/coins/${coinFiles[game.levels.material] ?? 'gold'}.webp`}
                alt=""
                style={{ left: `${coinX * 100}%`, top: `${((row + 0.5) * 100) / ROWS}%` }}
              />
            </>
          ) : (
            <span className="lane-idle">{owned ? '待機中' : '未取得'}</span>
          )}
        </div>
        {fresh && (
          <span className="lane-pop" key={lane.next} data-win={won > 0}>
            {won > 0 ? `+${fmt(won)} G` : 'ハズレ'}
          </span>
        )}
      </div>
      <div className="lane-controls">
        <strong>
          自動削り機 {index + 1}号
          {owned && <small>{running ? `${card(lane.ticket!.id).name}を削っています ${Math.floor(progress * 100)}%` : '待機中'}</small>}
        </strong>
        {!owned ? (
          voucher ? (
            <Link to={'/product/' + machineId(index)}>Mamazonで引き換える ↗</Link>
          ) : (
            <button onClick={openUpgrades}>購入チケットへ</button>
          )
        ) : (
          <>
            <div className="lane-row">
              <select
                aria-label={`${index + 1}号機のカード`}
                value={lane.selected}
                onChange={(e) => send({ type: 'select', lane: index, id: e.target.value as CardId })}
              >
                {cards
                  .filter((c) => c.auto && game.lifetime >= threshold[tier(c.id) - 1])
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} · {fmt(price(game, c.id))} G
                    </option>
                  ))}
              </select>
              <button
                disabled={running || !canBuy(game, lane.selected, now)}
                onClick={() => send({ type: 'load', lane: index })}
              >
                {running ? '稼働中' : '1枚セット'}
              </button>
            </div>
            <div className="lane-meter" role="progressbar" aria-label="削り進捗" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(progress * 100)}>
              <i style={{ width: `${progress * 100}%` }} />
            </div>
            <label className="lane-repeat">
              <input
                type="checkbox"
                disabled={!game.levels.refill}
                checked={lane.repeat}
                onChange={(e) => send({ type: 'repeat', lane: index, enabled: e.target.checked })}
              />{' '}
              自動補充{!game.levels.refill && '（強化で解放）'}
            </label>
            {lane.result && <small className="lane-result">前回：{lane.result}</small>}
          </>
        )}
      </div>
    </div>
  );
}
