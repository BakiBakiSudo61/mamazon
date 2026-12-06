import { Crosshair, Dices, Gem, PackageOpen, ScanLine } from 'lucide-react';
import type { TableSnapshot } from '../../../shared/pvpRoom';
import { itemNames, type GameView, type ItemKey } from '../../../shared/pvpTables';
import styles from './PvpTables.module.css';

const itemImages = import.meta.glob<string>('../../assets/pvp-items/*.webp', {
  eager: true,
  import: 'default',
});

export function ItemPortrait({ item }: { item: ItemKey }) {
  return (
    <span className={styles.itemPortrait} aria-hidden="true">
      <img src={itemImages['../../assets/pvp-items/' + item + '.webp']} alt="" decoding="async" />
    </span>
  );
}

function itemOutcome(g: GameView, item: ItemKey, me: number, targetName: string) {
  const actor = g.players.find((p) => p.seat === g.event.actor);
  switch (item) {
    case 'lens':
      return g.event.actor === me && g.peek !== null
        ? '次は' + (g.peek ? '実弾' : '空弾') + '（自分だけに表示）'
        : '使用者が次の弾を確認';
    case 'vent':
      return (g.event.live ? '実弾' : '空弾') + 'を1発排出';
    case 'boost':
      return 'この手番の実弾ダメージが2に上昇';
    case 'heal':
      return 'ライフを1回復' + (actor ? ' · 現在 ' + actor.life + ' / 3' : '');
    case 'jammer':
      return targetName + 'の次の手番をスキップ';
    case 'reverse':
      return '手番が' + (g.direction > 0 ? '時計回り' : '反時計回り') + 'に反転';
  }
}

export function PvpEventNotice({ room, fallback }: { room: TableSnapshot; fallback: string }) {
  const g = room.view;
  const name = (seat: number | undefined) => room.seats.find((p) => p.seat === seat)?.name ?? 'プレイヤー';
  const event = g?.event;
  if (g && event && !room.notice) {
    if (event.kind === 'pulse') {
      const self = event.actor === event.target;
      return (
        <div className={styles.notice} data-tone={event.live ? 'live' : 'blank'} key={event.id} role="status">
          <Crosshair aria-hidden="true" />
          <div>
            <small>
              {name(event.actor)} → {self ? '自分' : name(event.target)}
            </small>
            <strong>
              {event.live
                ? '実弾！ ' + name(event.target) + 'のライフ −' + (event.damage ?? 1)
                : '空弾 · ' + (self ? '続けて行動できます' : 'ダメージなし')}
            </strong>
          </div>
        </div>
      );
    }
    if (event.kind === 'item' && event.item) {
      const item = event.item;
      return (
        <div className={`${styles.notice} ${styles.itemNotice}`} data-item={item} key={event.id} role="status">
          <ItemPortrait item={item} />
          <div>
            <small>
              {name(event.actor)}が{itemNames[item]}を使用
            </small>
            <strong>{itemOutcome(g, item, room.me, name(event.target))}</strong>
          </div>
        </div>
      );
    }
    if (event.kind === 'doubt' && g.bid) {
      const face = g.bid.face;
      const matches = g.players.reduce((n, p) => n + (p.dice?.filter((d) => d === face).length ?? 0), 0);
      return (
        <div className={styles.notice} key={event.id} role="status">
          <Dices aria-hidden="true" />
          <div>
            <small>
              {name(event.actor)}が{name(g.bid.seat)}にダウト · {face}の目を{g.bid.count}個と宣言
            </small>
            <strong>
              全員公開。{face}の目は{matches}個 · {name(event.target)}のダイス −1
            </strong>
          </div>
        </div>
      );
    }
    if (event.kind === 'bid' && g.bid) {
      return (
        <div className={styles.notice} key={event.id} role="status">
          <ScanLine aria-hidden="true" />
          <div>
            <small>{name(event.actor)}の宣言</small>
            <strong>
              {g.bid.face}の目が{g.bid.count}個以上
            </strong>
          </div>
        </div>
      );
    }
    if (event.kind === 'open') {
      const top = Math.max(...g.players.map((p) => p.score));
      const leaders = g.players
        .filter((p) => p.score === top)
        .map((p) => name(p.seat))
        .join('・');
      const finished = g.stage === 'finished';
      return (
        <div className={styles.notice} key={event.id} role="status">
          {finished ? <Gem aria-hidden="true" /> : <PackageOpen aria-hidden="true" />}
          <div>
            <small>
              {g.round}箱目を開封 · {finished ? '最終結果' : '途中経過'}
            </small>
            <strong>
              {leaders}が{top.toLocaleString('ja-JP')} ptで{finished ? '勝利' : '首位'}
            </strong>
          </div>
        </div>
      );
    }
  }
  return (
    <p className={styles.message} role="status">
      {room.notice || g?.message || fallback}
    </p>
  );
}
