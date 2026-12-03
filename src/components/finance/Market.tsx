import { useState, useEffect, useId } from 'react';
import { ChevronDown, Minus, Plus, Loader, Flame, Zap, Wallet } from 'lucide-react';
import { marketChange, type MarketStory } from '../../../shared/market';
import { api } from '../../api/client';
import { useAuthStore } from '../../stores/authStore';
import { useUIStore } from '../../stores/uiStore';
import { MarketArticle, MarketLead, MarketNewsFeed } from './MarketNews';
import { AnimatedNumber } from './ui/AnimatedNumber';
import { useMarketNews } from './useMarketNews';
import kit from './ui/kit.module.css';
import styles from './Market.module.css';

const tickers = ['MMZN', 'NVDX', 'BTK', 'ETB'];
const tradeTime = new Intl.DateTimeFormat('ja-JP', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Asia/Tokyo' });
const filters = [['all', 'すべて'], ['stock', '株式'], ['crypto', '仮想通貨'], ['owned', '保有中']] as const;

const ASSET_COLORS: Record<string, string> = {
  MMZN: '#FF9900', PEAR: '#8fcf8f', MCHD: '#00adef', GOGL: '#4285f4',
  NVDX: '#76b900', BTK: '#f7931a', ETB: '#627eea', SLC: '#9945ff',
  DMC: '#c3a634', MMC: '#e94560', PPC: '#4caf50',
};

interface Asset {
  id: string;
  name: string;
  type: 'stock' | 'crypto';
  description: string;
  hasHalving: boolean;
}

interface PortfolioItem {
  asset_id: string;
  quantity: number;
  avg_buy_price: number;
}

type Filter = 'all' | 'stock' | 'crypto' | 'owned';

interface MarketPrices {
  prices: Record<string, number>;
  halvingDaysLeft: Record<string, number>;
  changes?: Record<string, number>;
  sampledAt?: number;
}

// Mirrors the server: slippage 2% (>=10) / 5% (>=50), then a 3% fee
function buyCost(price: number, q: number) {
  const base = price * q;
  const slip = Math.floor(base * (q >= 50 ? 0.05 : q >= 10 ? 0.02 : 0));
  return base + slip + Math.floor((base + slip) * 0.03);
}
function maxBuy(cash: number, price: number) {
  if (!price) return 0;
  let q = Math.floor(cash / (price * 1.03));
  while (q > 0 && buyCost(price, q) > cash) q--;
  return q;
}

const yen = (n: number) => `¥${Math.round(n).toLocaleString()}`;
const pct = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;

function getPortfolio() {
  return api.get<PortfolioItem[]>('/finance/portfolio').catch((error) => {
    console.error(error);
    return null;
  });
}

function AssetLogo({ id, type }: { id: string; type: string }) {
  const color = ASSET_COLORS[id] || (type === 'crypto' ? '#7c3aed' : '#1e40af');
  return (
    <span className={styles.logo} aria-hidden="true" style={{ background: `linear-gradient(145deg, color-mix(in srgb, ${color} 30%, #212c27), #15241d)` }}>
      {id.slice(0, 2)}
    </span>
  );
}

function Sparkline({ data, up, big }: { data: number[]; up: boolean; big?: boolean }) {
  const id = `sp${useId().replace(/:/g, '')}`;
  if (data.length < 2) return <span className={big ? styles.chartEmpty : styles.sparkEmpty} />;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const H = big ? 100 : 30;
  const pts = data.map((v, i) => [(i / (data.length - 1)) * 100, H - 3 - ((v - min) / range) * (H - 6)]);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
  const color = up ? '#9ed8b0' : '#fba69d';
  return (
    <svg viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" className={big ? styles.chart : styles.spark} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={big ? 0.3 : 0.2} />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L100,${H} L0,${H} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth={big ? 2 : 1.5} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function Market() {
  const { user, fetchMe } = useAuthStore();
  const addToast = useUIStore((s) => s.addToast);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [assetsStatus, setAssetsStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [quoteFrame, setQuoteFrame] = useState<{ current: MarketPrices; previous: Record<string, number>; tick: number }>();
  const [stale, setStale] = useState(false);
  const [priceHistory, setPriceHistory] = useState<Record<string, number[]>>({});
  const [portfolio, setPortfolio] = useState<PortfolioItem[]>([]);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [trading, setTrading] = useState<string | null>(null);
  const [lastTrade, setLastTrade] = useState<{ id: string; text: string; ok: boolean } | null>(null);
  const [article, setArticle] = useState<MarketStory | null>(null);
  const [target, setTarget] = useState<{ id: string } | null>(null);
  const news = useMarketNews();
  const featured = news.stories.find((story) => story.type === 'brief');
  const prices = quoteFrame?.current.prices ?? {};
  const sampledAt = quoteFrame?.current.sampledAt;
  const halvingDaysLeft = quoteFrame?.current.halvingDaysLeft ?? {};

  useEffect(() => {
    let cancelled = false;
    api.get<Asset[]>('/finance/market/assets').then((list) => {
      if (cancelled) return;
      setAssets(list);
      setAssetsStatus('ready');
    }).catch(() => {
      if (!cancelled) setAssetsStatus('error');
    });
    return () => { cancelled = true; };
  }, [loadAttempt]);

  useEffect(() => {
    let cancelled = false;
    void getPortfolio().then((data) => {
      if (!cancelled && data) setPortfolio(data);
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let next: ReturnType<typeof setTimeout>;
    async function fetchHistory() {
      try {
        const history = await api.get<Record<string, number[]>>('/finance/market/history');
        if (!cancelled) setPriceHistory(history);
      } catch {
        // Keep the most recent successful chart while the connection recovers.
      } finally {
        if (!cancelled) next = setTimeout(fetchHistory, 60_000);
      }
    }
    void fetchHistory();
    return () => { cancelled = true; clearTimeout(next); };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let next: ReturnType<typeof setTimeout>;
    async function fetchPrices() {
      try {
        const result = await api.get<MarketPrices>('/finance/market/prices');
        if (cancelled) return;
        setQuoteFrame((previous) => ({
          current: result,
          previous: previous?.current.prices ?? {},
          tick: (previous?.tick ?? 0) + 1,
        }));
        setStale(false);
      } catch {
        if (!cancelled) setStale(true);
      } finally {
        if (!cancelled) next = setTimeout(fetchPrices, 5000);
      }
    }
    void fetchPrices();
    return () => { cancelled = true; clearTimeout(next); };
  }, []);

  function showAsset(id: string) {
    setFilter('all');
    setOpen(id);
    setTarget({ id });
  }

  useEffect(() => {
    if (!target || !assets.length) return;
    const frame = requestAnimationFrame(() => {
      const row = document.getElementById(`market-quote-${target.id}`);
      row?.focus({ preventScroll: true });
      row?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
    });
    return () => cancelAnimationFrame(frame);
  }, [assets, target]);

  const handleTrade = async (assetId: string, action: 'buy' | 'sell') => {
    const quantity = qty[assetId] || 0;
    if (quantity <= 0) return;
    setTrading(`${assetId}:${action}`);
    try {
      const res = await api.post<{
        quantity: number; fee?: number; slippage?: number; tax?: number; earned?: number; totalCost?: number
      }>(`/finance/market/${action}`, { assetId, quantity });

      const parts = action === 'buy'
        ? [`${res.quantity} ${assetId} を購入`, res.totalCost ? `支払 ${yen(res.totalCost)}` : '', res.fee ? `手数料 ${yen(res.fee)}` : '', res.slippage ? `スリッページ ${yen(res.slippage)}` : '']
        : [`${res.quantity} ${assetId} を売却`, res.earned ? `受取 ${yen(res.earned)}` : '', res.fee ? `手数料 ${yen(res.fee)}` : '', res.tax ? `税 ${yen(res.tax)}` : ''];
      const text = parts.filter(Boolean).join(' ・ ');
      setLastTrade({ id: assetId, text, ok: true });
      addToast({ type: 'success', message: text });
      setQty({ ...qty, [assetId]: 0 });
      await fetchMe();
      const updatedPortfolio = await getPortfolio();
      if (updatedPortfolio) setPortfolio(updatedPortfolio);
    } catch (err) {
      const text = err instanceof Error ? err.message : 'エラーが発生しました';
      setLastTrade({ id: assetId, text, ok: false });
      addToast({ type: 'error', message: text });
    }
    setTrading(null);
  };

  // ----- Derived values -----
  const holdings = portfolio.map((p) => {
    const price = prices[p.asset_id] || 0;
    const value = price * p.quantity;
    const cost = p.avg_buy_price * p.quantity;
    return { ...p, price, value, cost, pl: value - cost };
  });
  const totalValue = holdings.reduce((a, h) => a + h.value, 0);
  const totalCost = holdings.reduce((a, h) => a + h.cost, 0);
  const totalPL = totalValue - totalCost;
  const cash = Number(user?.finance_balance ?? 0);

  const change = (id: string) => {
    const h = priceHistory[id] || [];
    return quoteFrame?.current.changes?.[id] ?? marketChange(h[0] ?? 0, prices[id] ?? h.at(-1) ?? 0);
  };

  const shown = assets.filter((a) =>
    filter === 'all' ? true : filter === 'owned' ? portfolio.some((p) => p.asset_id === a.id) : a.type === filter,
  );

  return (
    <div className={styles.market}>
      {assets.length > 0 && (
        <section className={styles.ticker} aria-label="主要銘柄、1時間の変動率">
          {tickers.map((id) => {
            const asset = assets.find((item) => item.id === id);
            const price = prices[id];
            const movement = change(id);
            return asset && (
              <button key={id} className={styles.tickerItem} type="button" onClick={() => showAsset(id)}>
                <span>{asset.name}<small>{id}</small></span>
                <strong>{price ? yen(price) : '—'}</strong>
                {price && <span className={movement >= 0 ? styles.up : styles.down}>{pct(movement)}</span>}
              </button>
            );
          })}
        </section>
      )}
      <div className={styles.overview}>
        <MarketLead story={featured} read={setArticle} />
        <section className={styles.summary} aria-labelledby="market-overview">
          <h2 className={styles.summaryTitle} id="market-overview"><Wallet size={17} aria-hidden="true" /> 総資産</h2>
          <AnimatedNumber value={Math.round(cash + totalValue)} prefix="¥" className={styles.total} />
          <div className={styles.summaryRow}>
            <span className={`${styles.plPill} ${totalPL >= 0 ? styles.up : styles.down}`}>
              {totalPL >= 0 ? '▲' : '▼'} {yen(Math.abs(totalPL))}
              {totalCost > 0 && <em>{pct((totalPL / totalCost) * 100)}</em>}
            </span>
            <span className={styles.muted}>含み損益</span>
          </div>
          <dl className={styles.split}>
            <div><dt>現金</dt><dd>{yen(cash)}</dd></div>
            <div><dt>評価額</dt><dd>{yen(totalValue)}</dd></div>
            <div><dt>保有銘柄</dt><dd>{portfolio.length}</dd></div>
          </dl>
        </section>
      </div>

      <div className={styles.columns}>
        <div className={styles.quotes}>
          <div className={styles.quotesHeading}>
            <h2 className={styles.quotesTitle} id="market-quotes">銘柄一覧</h2>
            {stale ? <span role="status">価格の接続を再試行中</span> : sampledAt && (
              <span>更新 <time dateTime={new Date(sampledAt).toISOString()}>{tradeTime.format(sampledAt)}</time> JST</span>
            )}
          </div>
          <div className={kit.segmented} role="group" aria-label="銘柄の絞り込み">
            {filters.map(([value, label]) => (
              <button key={value} aria-pressed={filter === value} className={`${kit.segment} ${filter === value ? kit.segmentActive : ''}`} onClick={() => setFilter(value)}>
                {label}
              </button>
            ))}
          </div>
          <section className={`${kit.panel} ${styles.list}`} aria-labelledby="market-quotes">
            {assetsStatus === 'loading' && (
              <div className={styles.loading} role="status"><Loader size={20} className={kit.spinner} aria-hidden="true" />銘柄を読み込み中</div>
            )}
            {assetsStatus === 'error' && (
              <div className={styles.loading}>
                <span role="status">銘柄を読み込めませんでした。</span>
                <button type="button" className={kit.ghost} onClick={() => { setAssetsStatus('loading'); setLoadAttempt((value) => value + 1); }}>再読み込み</button>
              </div>
            )}
            {assetsStatus === 'ready' && shown.length === 0 && (
              <p className={styles.empty}>{filter === 'owned' ? '保有している銘柄はまだありません' : '表示できる銘柄がありません'}</p>
            )}
            {shown.map((asset) => {
              const price = prices[asset.id] || 0;
              const prev = quoteFrame?.previous[asset.id] ?? price;
              const tickDir = price > prev ? 'up' : price < prev ? 'down' : '';
              const ch = change(asset.id);
              const up = ch >= 0;
              const hist = priceHistory[asset.id] || [];
              const isOpen = open === asset.id;
              const held = holdings.find((h) => h.asset_id === asset.id);
              const q = qty[asset.id] || 0;
              const halving = asset.hasHalving ? halvingDaysLeft[asset.id] : undefined;

              return (
                <div key={asset.id} className={`${styles.item} ${isOpen ? styles.itemOpen : ''}`}>
                  <button type="button" className={styles.row} id={`market-quote-${asset.id}`} onClick={() => setOpen(isOpen ? null : asset.id)}
                    aria-expanded={isOpen} aria-controls={isOpen ? `market-detail-${asset.id}` : undefined}>
                    <AssetLogo id={asset.id} type={asset.type} />
                    <span className={styles.nameCol}>
                      <span className={styles.name}>{asset.name}</span>
                      <span className={styles.meta}>
                        {asset.id}
                        <span className={`${styles.tag} ${asset.type === 'crypto' ? styles.tagCrypto : ''}`}>{asset.type === 'crypto' ? '暗号' : '株'}</span>
                        {held && <span className={styles.tagOwn}>{held.quantity}</span>}
                      </span>
                    </span>
                    <span className={styles.sparkCol}><Sparkline data={hist.slice(-30)} up={up} /></span>
                    <span className={styles.priceCol}>
                      <span key={`${asset.id}-${quoteFrame?.tick ?? 0}`} className={`${styles.price} ${tickDir ? styles[`flash_${tickDir}`] : ''}`}>{price ? yen(price) : '—'}</span>
                      <span className={`${styles.chg} ${up ? styles.up : styles.down}`}>{price ? pct(ch) : '—'}</span>
                    </span>
                    <ChevronDown size={16} className={styles.chev} />
                  </button>

                  {isOpen && (
                    <div className={styles.detail} id={`market-detail-${asset.id}`}>
                      {hist.length > 1 && (
                        <figure className={styles.chartFrame} aria-label="直近1時間の価格推移">
                          <figcaption><span>1時間の高値 {yen(Math.max(...hist))}</span><span>安値 {yen(Math.min(...hist))}</span></figcaption>
                          <div className={styles.chartWrap}><Sparkline data={hist} up={up} big /></div>
                          <div className={styles.chartAxis}><span>1時間前</span><span>直近</span></div>
                        </figure>
                      )}
                      <p className={styles.desc}>
                        {asset.description}
                        {halving !== undefined && (
                          <span className={styles.halving}>
                            {halving === 0 ? <><Flame size={12} /> 本日半減期</> : <><Zap size={12} /> 半減期まで{halving}日</>}
                          </span>
                        )}
                      </p>

                      {held && (
                        <div className={styles.position}>
                          <div><span className={styles.muted}>保有数</span><b>{held.quantity.toLocaleString()}</b></div>
                          <div><span className={styles.muted}>平均取得</span><b>{yen(held.avg_buy_price)}</b></div>
                          <div><span className={styles.muted}>損益</span><b className={held.pl >= 0 ? styles.up : styles.down}>{held.pl >= 0 ? '+' : '−'}{yen(Math.abs(held.pl))}</b></div>
                        </div>
                      )}

                      <div className={styles.trade}>
                        <div className={styles.stepper}>
                          <button onClick={() => setQty({ ...qty, [asset.id]: Math.max(0, q - 1) })} aria-label="減らす"><Minus size={16} /></button>
                          <input
                            type="text"
                            inputMode="numeric"
                            placeholder="数量"
                            value={q || ''}
                            onChange={(e) => setQty({ ...qty, [asset.id]: parseInt(e.target.value.replace(/[^0-9]/g, ''), 10) || 0 })}
                            aria-label="数量"
                          />
                          <button onClick={() => setQty({ ...qty, [asset.id]: q + 1 })} aria-label="増やす"><Plus size={16} /></button>
                        </div>
                        <div className={styles.quickQty}>
                          <button onClick={() => setQty({ ...qty, [asset.id]: price ? maxBuy(cash, price) : 0 })}>最大購入</button>
                          {held && <button onClick={() => setQty({ ...qty, [asset.id]: held.quantity })}>全て売却</button>}
                        </div>
                        <div className={styles.estimate}>
                          <span className={styles.muted}>購入時（手数料込）</span>
                          <b className={buyCost(price, q) > cash ? styles.down : ''}>{yen(buyCost(price, q))}</b>
                        </div>
                        <div className={styles.tradeBtns}>
                          <button className={kit.success} onClick={() => handleTrade(asset.id, 'buy')} disabled={!price || !q || trading !== null}>
                            {trading === `${asset.id}:buy` ? <Loader size={16} className={kit.spinner} /> : '買う'}
                          </button>
                          <button className={kit.danger} onClick={() => handleTrade(asset.id, 'sell')} disabled={!price || !q || !held || trading !== null}>
                            {trading === `${asset.id}:sell` ? <Loader size={16} className={kit.spinner} /> : '売る'}
                          </button>
                        </div>
                        {lastTrade?.id === asset.id && (
                          <p className={`${styles.tradeMsg} ${lastTrade.ok ? styles.up : styles.down}`}>{lastTrade.text}</p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </section>
          <p className={styles.footnote}>価格は約5秒ごとに更新。変動率は1時間前との比較です。取引には手数料とスリッページがかかります。</p>
        </div>
        <MarketNewsFeed feed={news} featured={featured} read={setArticle} />
      </div>
      {article && <MarketArticle story={article} onClose={() => setArticle(null)} onAsset={showAsset} />}
    </div>
  );
}
