import { Package } from 'lucide-react';
import { Link } from 'react-router-dom';
import styles from './Brand.module.css';

export function Brand() {
  return (
    <Link to="/home" className={styles.brand} aria-label="Mamazon ホーム">
      <span className={styles.mark}><Package size={21} strokeWidth={1.8} aria-hidden="true" /></span>
      Mamazon<span className={styles.dot} aria-hidden="true">.</span>
    </Link>
  );
}
