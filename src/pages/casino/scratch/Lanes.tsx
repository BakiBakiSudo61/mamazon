import { useEffect, useRef, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { card, cards, machineId, threshold, tier, type CardId } from '../../../../shared/scratch/catalog';
import { canBuy, price, type Game, type Lane } from '../../../../shared/scratch/game';
import type { ScratchAction } from '../../../../shared/scratch/actions';
import { coinBurst, prefersReducedMotion, sfx } from '../../../components/finance/fx/casinoFx';
import { frameOf } from './frames';

const fmt = (n: number) => n.toLocaleString('ja-JP');
/** 自動機の結果（「カード名 1,234 G ／ +2 PP」）から獲得額を読む */
const wonOf = (result: string) => Number(/ ([\d,]+) (?:円|G) ／/.exec(result)?.[1]?.replaceAll(',', '') ?? 0);

/**
 * 自動削り機1台分。稼働中は真鍮のホイールが回り、削っている券が取り出し口から少しずつ出てくる。
 * 1枚削り終わると、その結果を機械の上に浮かべ、当たりなら金貨を飛ばす。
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

  return (
    <div className="scratch-lane" data-owned={owned}>
      <div
        ref={machine}
        className="lane-machine"
        data-running={running}
        style={{ '--p': progress } as CSSProperties}
        aria-hidden="true"
      >
        <img className="lane-body" src="/scratch/machine.webp" alt="" />
        <span className="lane-wheel" />
        {running && lane.ticket && (
          <span className="lane-card" key={lane.ticket.serial}>
            <img src={`/scratch/cards/${lane.ticket.id}.webp`} alt="" />
            <i />
          </span>
        )}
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
