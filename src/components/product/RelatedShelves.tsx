import { useEffect, useState } from 'react';
import { ShoppingBag, Store as StoreIcon } from 'lucide-react';
import { productsApi } from '../../api/products';
import { catalogPath } from '../../catalog';
import { storeTone, toneOf, toneVars } from '../../catalogTheme';
import type { Product } from '../../types';
import { ProductShelf, ShelfMark } from './ProductShelf';

type Related = { id: string; category: Product[]; store: Product[]; together: Product[] };

/** 商品詳細の下に出す、一緒に購入された・同じストア・同じカテゴリの棚 */
export function RelatedShelves({ product, storeName, brandColor }: { product: Product; storeName?: string; brandColor?: string | null }) {
  const [related, setRelated] = useState<Related>();
  useEffect(() => {
    let current = true;
    productsApi.related(product.id).then((r) => { if (current) setRelated({ id: product.id, ...r }); }, () => {});
    return () => { current = false; };
  }, [product.id]);
  if (related?.id !== product.id) return null;

  const cat = toneOf(product.category);
  return (
    <>
      {related.together.length > 0 && (
        <ProductShelf id="together" title="この商品を買った人はこんな商品も買っています" tone={toneVars({ bg: '#fde3dc', accent: '#c8452a', ink: '#6b2312' })} badge={<ShelfMark icon={ShoppingBag} />} products={related.together} />
      )}
      {related.store.length > 0 && (
        <ProductShelf
          id="store"
          title={`${storeName ?? 'このストア'}の他の商品`}
          tone={toneVars(storeTone(brandColor))}
          badge={<ShelfMark icon={StoreIcon} />}
          link={{ to: `/store/${product.store_id}`, label: 'ストアを見る' }}
          products={related.store}
        />
      )}
      {related.category.length > 0 && (
        <ProductShelf
          id="category"
          title={`${product.category}の関連商品`}
          tone={toneVars(cat)}
          badge={<ShelfMark icon={cat.icon} />}
          link={{ to: catalogPath({ c: product.category }), label: 'すべて見る' }}
          products={related.category}
        />
      )}
    </>
  );
}
