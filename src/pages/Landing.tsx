import { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Heart, ShoppingBag, Store } from 'lucide-react';
import { BASE_URL } from '../api/client';
import { Brand } from '../components/layout/Brand';
import { useAuthStore } from '../stores/authStore';
import { saveCasinoRoomInvite } from '../utils/casinoRoomInvite';
import hero from './ShopHero.module.css';
import styles from './Landing.module.css';

const features = [
  { icon: ShoppingBag, title: '商品を見つける', text: '日用品から、現実にはないアイテムまで。カテゴリや検索から探せます。' },
  { icon: Heart, title: '気になるものを保存', text: 'お気に入りや欲しいものリストにまとめて、あとから見返せます。' },
  { icon: Store, title: '自分のお店を開く', text: 'ストアを作って、思いついた架空の商品を並べてみましょう。' },
];

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.84 0-5.25-1.92-6.11-4.49H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.89 14.14a6.58 6.58 0 0 1 0-4.28V7.02H2.18a11 11 0 0 0 0 9.96z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.02l3.71 2.84C6.75 7.3 9.16 5.38 12 5.38z" />
    </svg>
  );
}

export function Landing() {
  const { user, initialized } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (initialized && user) navigate('/home', { replace: true });
  }, [initialized, user, navigate]);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Brand />
        <Link to="/search" className={styles.browse}>商品一覧 <ArrowRight size={17} aria-hidden="true" /></Link>
      </header>
      <main className={styles.main}>
        <section className={hero.panel} aria-labelledby="landing-title">
          <div className={hero.art} aria-hidden="true" />
          <div className={hero.content}>
            <h1 id="landing-title" className={hero.headline}>架空のお店で、<br />本気のお買いもの。</h1>
            <p className={hero.description}>想像から生まれた商品を見つけたり、自分のストアに並べたり。Mamazon は架空のショッピングを楽しめるマーケットです。</p>
            <div className={hero.actions}>
              <Link to="/home" className={hero.primary}>お店をのぞく <ArrowRight size={18} aria-hidden="true" /></Link>
              <a href={`${BASE_URL}/auth/google`} className={hero.secondary} onClick={() => saveCasinoRoomInvite(location.state?.from)}><GoogleMark /> Google でログイン</a>
            </div>
          </div>
        </section>
        <section className={styles.features} aria-label="Mamazon でできること">
          {features.map(({ icon: Icon, title, text }) => (
            <div key={title} className={styles.feature}>
              <span className={styles.featureIcon}><Icon size={23} strokeWidth={1.7} aria-hidden="true" /></span>
              <div><h2>{title}</h2><p>{text}</p></div>
            </div>
          ))}
        </section>
      </main>
      <footer className={styles.footer}>© 2026 Mamazon</footer>
    </div>
  );
}
