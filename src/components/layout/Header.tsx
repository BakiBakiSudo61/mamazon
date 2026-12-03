import { useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronDown, Coins, Crown, Heart, ListPlus, LogOut, Package, Search, ShoppingCart, Store, User } from 'lucide-react';
import { catalogPath, categories } from '../../catalog';
import { useAuthStore } from '../../stores/authStore';
import { useCartStore } from '../../stores/cartStore';
import { Brand } from './Brand';
import styles from './Header.module.css';

const accountLinks = [
  { to: '/orders', label: '注文履歴', icon: Package },
  { to: '/account', label: 'アカウント', icon: User },
  { to: '/favorites', label: 'お気に入り', icon: Heart },
  { to: '/wishlist', label: '欲しいものリスト', icon: ListPlus },
  { to: '/collection', label: 'コレクション', icon: Crown },
  { to: '/finance', label: 'ファイナンス・カジノ', icon: Coins },
];

export function Header() {
  const { user, logout } = useAuthStore();
  const totalCount = useCartStore((s) => s.totalCount());
  const navigate = useNavigate();
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const searching = location.pathname === '/search';
  const category = searching ? params.get('c') ?? '' : '';
  const query = searching ? params.get('q') ?? '' : '';
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get('q');
    navigate(catalogPath({ q: typeof value === 'string' ? value.trim() : '', c: category }));
  }

  async function handleLogout() {
    setMenuOpen(false);
    await logout();
    navigate('/');
  }

  return (
    <header className={styles.header} onKeyDown={(event) => {
      if (event.key === 'Escape' && menuOpen) {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    }}>
      <div className={styles.inner}>
        <div className={styles.brandArea}>
          {location.pathname !== '/home' && !searching && (
            <button type="button" className={styles.iconButton} aria-label="前のページに戻る" onClick={() => {
              if (window.history.state?.idx > 0) navigate(-1);
              else navigate('/home');
            }}><ArrowLeft size={19} aria-hidden="true" /></button>
          )}
          <Brand />
        </div>
        <form className={styles.searchForm} onSubmit={handleSearch} role="search" key={location.key}>
          <Search size={19} aria-hidden="true" className={styles.searchIcon} />
          <input type="search" name="q" defaultValue={query} aria-label="商品名やキーワード" placeholder="商品名やキーワードで探す" enterKeyHint="search" />
          <button type="submit">検索</button>
        </form>
        <nav className={styles.actions} aria-label="アカウントとカート">
          {user ? (
            <>
              <div className={styles.userMenu}>
                <button type="button" ref={menuButton} className={styles.accountButton} aria-expanded={menuOpen} aria-controls={menuOpen ? 'shop-account-links' : undefined} onClick={() => setMenuOpen(!menuOpen)}>
                  <User size={19} aria-hidden="true" /><span>アカウント</span><ChevronDown size={13} aria-hidden="true" />
                </button>
                {menuOpen && (
                  <div id="shop-account-links" className={styles.dropdown}>
                    <p>{user.display_name} さん</p>
                    {accountLinks.map(({ to, label, icon: Icon }) => (
                      <Link key={to} to={to} onClick={() => setMenuOpen(false)}><Icon size={16} aria-hidden="true" />{label}</Link>
                    ))}
                    {(user.role === 'seller' || user.role === 'both') && (
                      <Link to="/seller/dashboard" onClick={() => setMenuOpen(false)}><Store size={16} aria-hidden="true" />出品者ダッシュボード</Link>
                    )}
                    <button type="button" onClick={handleLogout}><LogOut size={16} aria-hidden="true" />ログアウト</button>
                  </div>
                )}
              </div>
              <Link to="/cart" className={styles.cart} aria-label={totalCount ? `カート (${totalCount}件)` : 'カート'}>
                <ShoppingCart size={20} aria-hidden="true" />{totalCount > 0 && <span aria-hidden="true">{totalCount}</span>}
              </Link>
            </>
          ) : <Link to="/" className={styles.login}><User size={17} aria-hidden="true" />ログイン</Link>}
        </nav>
      </div>
      <nav className={styles.categories} aria-label="商品カテゴリ">
        <Link to={catalogPath({ q: query })} aria-current={searching && !category ? 'page' : undefined}>すべての商品</Link>
        {categories.map((name) => (
          <Link key={name} to={catalogPath({ c: name, q: query })} aria-current={category === name ? 'page' : undefined}>{name}</Link>
        ))}
      </nav>
      {menuOpen && <div className={styles.backdrop} aria-hidden="true" onClick={() => setMenuOpen(false)} />}
    </header>
  );
}
