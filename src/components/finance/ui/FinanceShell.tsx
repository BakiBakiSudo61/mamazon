import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { ChevronLeft, Wallet } from 'lucide-react';
import { useAuthStore } from '../../../stores/authStore';
import { AnimatedNumber } from './AnimatedNumber';
import { useFinanceChrome } from './useFinanceChrome';
import styles from './FinanceShell.module.css';

interface Props {
  title: string;
  backTo: string;
  backLabel: string;
  tone?: 'gold' | 'violet' | 'green';
  showBalance?: boolean;
  showNavigation?: boolean;
  children: ReactNode;
}

const destinations = [
  { to: '/finance', label: 'ファイナンス' },
  { to: '/finance/market', label: 'マーケット' },
  { to: '/finance/casino', label: 'カジノ' },
];

export function FinanceShell({
  title, backTo, backLabel, tone = 'gold', showBalance = true, showNavigation = true, children,
}: Props) {
  useFinanceChrome('#101614');
  const balance = Number(useAuthStore((s) => s.user?.finance_balance ?? 0));
  const previousBalance = useRef(balance);
  const [flash, setFlash] = useState<'up' | 'down' | null>(null);

  useEffect(() => {
    if (balance === previousBalance.current) return;
    const movement = balance > previousBalance.current ? 'up' : 'down';
    previousBalance.current = balance;
    const show = window.setTimeout(() => setFlash(movement), 0);
    const clear = window.setTimeout(() => setFlash(null), 700);
    return () => { window.clearTimeout(show); window.clearTimeout(clear); };
  }, [balance]);

  return (
    <div className={`${styles.shell} ${styles[tone]}`}>
      <a className={styles.skipLink} href="#finance-main">メインコンテンツへ移動</a>
      <div className={styles.glow} aria-hidden="true" />
      <header className={styles.header}>
        <div className={`${styles.headerInner} ${showNavigation ? styles.withNav : ''}`}>
          <div className={styles.heading}>
            <Link to={backTo} className={styles.back} aria-label={`${backLabel}へ戻る`}>
              <ChevronLeft size={19} aria-hidden="true" />
              <span className={styles.backLabel}>{backLabel}</span>
            </Link>
            <h1 className={styles.title}>{title}</h1>
          </div>
          {showNavigation && (
            <nav className={styles.nav} aria-label="ファイナンスのメニュー">
              {destinations.map(({ to, label }) => (
                <NavLink key={to} to={to} end={to === '/finance'} className={({ isActive }) => isActive ? styles.selected : undefined}>{label}</NavLink>
              ))}
            </nav>
          )}
          {showBalance && (
            <div
              className={`${styles.balance} ${flash === 'up' ? styles.flashUp : flash === 'down' ? styles.flashDown : ''}`}
              aria-label={`ファイナンス残高 ¥${balance.toLocaleString('ja-JP')}`}
              title="ファイナンス残高"
            >
              <Wallet size={17} aria-hidden="true" />
              <AnimatedNumber value={balance} prefix="¥" />
            </div>
          )}
        </div>
      </header>
      <main id="finance-main" className={styles.main} tabIndex={-1}>{children}</main>
    </div>
  );
}
