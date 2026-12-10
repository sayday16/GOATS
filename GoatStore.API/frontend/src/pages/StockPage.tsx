import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { getProducts } from '../api/endpoints';
import { ProductCondition, ProductStatus } from '../api/types';
import { isAdmin } from '../auth/session';
import { useSession } from '../auth/useSession';
import { Message } from '../components/Layout';
import { formatMoney, freeQuantity } from '../format';
import { useLoad } from '../useLoad';

export function StockPage() {
  const session = useSession();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [showSold, setShowSold] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const status = showSold ? ProductStatus.Sold : ProductStatus.InStock;
  const load = useCallback((signal: AbortSignal) => getProducts({ search: query, status }, signal), [query, status]);
  const { data, error, loading } = useLoad(load);

  return (
    <section>
      <div className="page-head">
        <h1 className="page-title">Склад</h1>
        {isAdmin(session) && <Link to="/stock/new" className="button button-small button-primary">+ Річ</Link>}
      </div>
      <input
        className="search"
        type="search"
        placeholder="Назва, бренд або артикул"
        aria-label="Пошук"
        value={search}
        onChange={e => setSearch(e.target.value)}
      />
      <div className="chips">
        <button type="button" className={showSold ? 'chip' : 'chip chip-active'} onClick={() => setShowSold(false)}>В наявності</button>
        <button type="button" className={showSold ? 'chip chip-active' : 'chip'} onClick={() => setShowSold(true)}>Продані</button>
      </div>
      <Message error={error} loading={loading && !data} empty={data?.length === 0 ? 'Нічого не знайдено.' : null} />
      <ul className="list">
        {data?.map(product => {
          const free = freeQuantity(product);
          return (
            <li key={product.id}>
              <Link to={`/stock/${product.id}`} className="row">
                <span className="row-main">
                  <span className="row-title">{product.title}</span>
                  <span className="row-sub">{product.brand} · {product.size}{product.sku ? ` · ${product.sku}` : ''}</span>
                  <span className="row-tags">
                    <span className="tag">{product.condition === ProductCondition.New ? 'Новий' : 'Вживаний'}</span>
                    {product.isUnique && <span className="tag">Унікальна</span>}
                    {product.isLowStock && <span className="tag tag-warn">Мало</span>}
                  </span>
                </span>
                <span className="row-side">
                  <span className="row-price">{formatMoney(product.salePrice)}</span>
                  {product.status === ProductStatus.InStock && (
                    product.reservedQuantity > 0
                      ? <span className="badge badge-warn">бронь {product.reservedQuantity}</span>
                      : !product.isUnique && <span className="badge">{free} шт.</span>
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
