import React, { lazy, Suspense, useEffect, useRef } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { useAuthStore } from './stores/authStore';
import { useCartStore } from './stores/cartStore';
import { Header } from './components/layout/Header';
import { Footer } from './components/layout/Footer';
import { Toasts } from './components/ui/Toasts';
import { Landing } from './pages/Landing';
import { Home } from './pages/Home';
import { Search } from './pages/Search';
import { ProductDetail } from './pages/ProductDetail';
import { Cart } from './pages/Cart';
import { Checkout } from './pages/Checkout';
import { OrderComplete } from './pages/OrderComplete';
import { Orders } from './pages/Orders';
import { OrderDetail } from './pages/OrderDetail';
import { Account } from './pages/Account';
import { Store } from './pages/Store';
import { gameKeys } from '../shared/pvpTables';
import { Lists } from './pages/Lists';
import { NotFound } from './pages/NotFound';
import { Help } from './pages/Help';
import { takeCasinoRoomInvite } from './utils/casinoRoomInvite';

// カジノ・ファイナンス・出品者・管理の画面は、開いたときに読み込む（ショップを開くだけで読み込まない）
const FinancePage = lazy(() => import('./pages/FinancePage').then((m) => ({ default: m.FinancePage })));
const CasinoLayout = lazy(() => import('./pages/casino/CasinoLayout').then((m) => ({ default: m.CasinoLayout })));
const Scratch = lazy(() => import('./pages/casino/scratch/Scratch').then((m) => ({ default: m.Scratch })));
const CasinoLobby = lazy(() => import('./pages/casino/CasinoLobby').then((m) => ({ default: m.CasinoLobby })));
const CasinoHighLow = lazy(() => import('./pages/casino/CasinoHighLow').then((m) => ({ default: m.CasinoHighLow })));
const CasinoSlots = lazy(() => import('./pages/casino/CasinoSlots').then((m) => ({ default: m.CasinoSlots })));
// 競馬はリニューアルのため一時休止中（払い戻しだけ受け取れる画面を出す）
const HorseRacingClosed = lazy(() => import('./pages/casino/HorseRacingClosed').then((m) => ({ default: m.HorseRacingClosed })));
const CasinoRoulette = lazy(() => import('./pages/casino/CasinoRoulette').then((m) => ({ default: m.CasinoRoulette })));
const CasinoBlackjack = lazy(() => import('./pages/casino/CasinoBlackjack').then((m) => ({ default: m.CasinoBlackjack })));
const CasinoOnlineBlackjack = lazy(() => import('./pages/casino/CasinoOnlineBlackjack').then((m) => ({ default: m.CasinoOnlineBlackjack })));
const CasinoDiceDuel = lazy(() => import('./pages/casino/CasinoDiceDuel').then((m) => ({ default: m.CasinoDiceDuel })));
const CasinoAntiFairplayPoker = lazy(() => import('./pages/casino/CasinoAntiFairplayPoker').then((m) => ({ default: m.CasinoAntiFairplayPoker })));
const CasinoBlindBid = lazy(() => import('./pages/casino/CasinoBlindBid').then((m) => ({ default: m.CasinoBlindBid })));
const CasinoMines = lazy(() => import('./pages/casino/CasinoMines').then((m) => ({ default: m.CasinoMines })));
const CasinoCrash = lazy(() => import('./pages/casino/CasinoCrash').then((m) => ({ default: m.CasinoCrash })));
const CasinoSicBo = lazy(() => import('./pages/casino/CasinoSicBo').then((m) => ({ default: m.CasinoSicBo })));
const CasinoLottery = lazy(() => import('./pages/casino/CasinoLottery').then((m) => ({ default: m.CasinoLottery })));
const MarketPage = lazy(() => import('./pages/MarketPage').then((m) => ({ default: m.MarketPage })));
const Collection = lazy(() => import('./pages/Collection').then((m) => ({ default: m.Collection })));
const AdminPage = lazy(() => import('./pages/admin/AdminPage').then((m) => ({ default: m.AdminPage })));
const SellerRegister = lazy(() => import('./pages/seller/SellerRegister').then((m) => ({ default: m.SellerRegister })));
const Dashboard = lazy(() => import('./pages/seller/Dashboard').then((m) => ({ default: m.Dashboard })));
const ProductForm = lazy(() => import('./pages/seller/ProductForm').then((m) => ({ default: m.ProductForm })));
const PvpTables = lazy(() => import('./pages/casino/PvpTables'));

const RequireAuth: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, initialized } = useAuthStore();
  const location = useLocation();
  if (!initialized) return <div className="page-loading">読み込み中...</div>;
  if (!user) return <Navigate to="/" state={{ from: location }} replace />;
  return <>{children}</>;
};

const RequireSeller: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, initialized } = useAuthStore();
  if (!initialized) return <div className="page-loading">読み込み中...</div>;
  if (!user) return <Navigate to="/" replace />;
  if (user.role !== 'seller' && user.role !== 'both') return <Navigate to="/seller/register" replace />;
  return <>{children}</>;
};

const RequireAdmin: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, initialized } = useAuthStore();
  if (!initialized) return <div className="page-loading">読み込み中...</div>;
  if (!user) return <Navigate to="/" replace />;
  if (!user.is_admin) return <Navigate to="/home" replace />;
  return <>{children}</>;
};

const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="app-layout">
    <a className="skip-link" href="#shop-content">商品コンテンツへ移動</a>
    <Header />
    <main className="app-main" id="shop-content" tabIndex={-1}>{children}</main>
    <Footer />
  </div>
);

const AppRoutes: React.FC = () => {
  const { fetchMe } = useAuthStore();
  const { fetchCart } = useCartStore();
  const { user } = useAuthStore();
  const { pathname, hash } = useLocation();
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  const previousPathname = useRef(pathname);

  useEffect(() => { fetchMe(); }, [fetchMe]);
  useEffect(() => { if (user) fetchCart(); }, [user, fetchCart]);
  useEffect(() => {
    if (!user || pathname !== '/home') return;
    const invite = takeCasinoRoomInvite();
    if (invite) navigate(invite, { replace: true });
  }, [user, pathname, navigate]);
  useEffect(() => {
    const pathChanged = previousPathname.current !== pathname;
    previousPathname.current = pathname;
    if (pathChanged && !hash && navigationType !== 'POP') {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [pathname, hash, navigationType]);

  return (
    <Suspense fallback={<div className="page-loading" role="status">読み込み中...</div>}>
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/home" element={<Layout><Home /></Layout>} />
      <Route path="/search" element={<Layout><Search /></Layout>} />
      <Route path="/product/:id" element={<Layout><ProductDetail /></Layout>} />
      <Route path="/store/:id" element={<Layout><Store /></Layout>} />
      <Route path="/lists" element={<Layout><RequireAuth><Lists /></RequireAuth></Layout>} />
      <Route path="/wishlist" element={<Navigate to="/lists" replace />} />
      <Route path="/favorites" element={<Navigate to="/lists" replace />} />
      <Route path="/collection" element={<Layout><RequireAuth><Collection /></RequireAuth></Layout>} />
      <Route path="/cart" element={<Layout><RequireAuth><Cart /></RequireAuth></Layout>} />
      <Route path="/checkout/*" element={<Layout><RequireAuth><Checkout /></RequireAuth></Layout>} />
      <Route path="/checkout/complete" element={<Layout><RequireAuth><OrderComplete /></RequireAuth></Layout>} />
      <Route path="/orders" element={<Layout><RequireAuth><Orders /></RequireAuth></Layout>} />
      <Route path="/orders/:id" element={<Layout><RequireAuth><OrderDetail /></RequireAuth></Layout>} />
      <Route path="/account" element={<Layout><RequireAuth><Account /></RequireAuth></Layout>} />
      <Route path="/finance" element={<RequireAuth><FinancePage /></RequireAuth>} />
      
      {/* Casino Nested Routes */}
      <Route path="/finance/casino" element={<RequireAuth><CasinoLayout /></RequireAuth>}>
        <Route index element={<CasinoLobby />} />
        <Route path="party" element={
          <React.Suspense fallback={<p>パーティを読み込み中…</p>}>
            <PvpTables />
          </React.Suspense>
        } />
        {gameKeys.map(game => (
          <Route key={game} path={game} element={
            <React.Suspense fallback={<p>卓を読み込み中…</p>}>
              <PvpTables key={game} game={game} />
            </React.Suspense>
          } />
        ))}
        <Route path="scratch" element={<Scratch />} />
        <Route path="mines" element={<CasinoMines />} />
        <Route path="crash" element={<CasinoCrash />} />
        <Route path="sic-bo" element={<CasinoSicBo />} />
        <Route path="highlow" element={<CasinoHighLow />} />
        <Route path="slots" element={<CasinoSlots />} />
        <Route path="slots/:machine" element={<CasinoSlots />} />
        <Route path="horseracing" element={<HorseRacingClosed />} />
        <Route path="roulette" element={<CasinoRoulette />} />
        <Route path="blackjack" element={<CasinoBlackjack />} />
        <Route path="blackjack/online" element={<CasinoOnlineBlackjack />} />
        <Route path="dice-duel" element={<CasinoDiceDuel />} />
        <Route path="anti-fairplay-poker" element={<CasinoAntiFairplayPoker />} />
        <Route path="blind-bid" element={<CasinoBlindBid />} />
        <Route path="lottery" element={<CasinoLottery />} />
      </Route>

      <Route path="/finance/market" element={<RequireAuth><MarketPage /></RequireAuth>} />
      <Route path="/seller/register" element={<Layout><RequireAuth><SellerRegister /></RequireAuth></Layout>} />
      <Route path="/seller/dashboard" element={<Layout><RequireSeller><Dashboard /></RequireSeller></Layout>} />
      <Route path="/seller/product/new" element={<Layout><RequireSeller><ProductForm mode="new" /></RequireSeller></Layout>} />
      <Route path="/seller/product/:id/edit" element={<Layout><RequireSeller><ProductForm mode="edit" /></RequireSeller></Layout>} />
      <Route path="/admin" element={<Layout><RequireAdmin><AdminPage /></RequireAdmin></Layout>} />
      <Route path="/help" element={<Layout><Help /></Layout>} />
      <Route path="*" element={<Layout><NotFound /></Layout>} />
    </Routes>
    </Suspense>
  );
};

const App: React.FC = () => (
  <BrowserRouter>
    <AppRoutes />
    <Toasts />
  </BrowserRouter>
);

export default App;
