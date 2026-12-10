import { useCallback, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { deleteProduct, getProduct } from '../api/endpoints';
import { ProductCondition, ProductStatus } from '../api/types';
import { isAdmin } from '../auth/session';
import { useSession } from '../auth/useSession';
import { Message } from '../components/Layout';
import { formatMoney, freeQuantity } from '../format';
import { useLoad } from '../useLoad';

export function ProductPage() {
  const { id = '' } = useParams();
  const session = useSession();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const load = useCallback((signal: AbortSignal) => getProduct(id, signal), [id]);
  const { data, error, loading } = useLoad(load);
  const product = data?.product;

  if (!product) return <Message error={error} loading={loading} />;

  const free = freeQuantity(product);
  const canOrder = product.status === ProductStatus.InStock && free > 0;
  const canManage = isAdmin(session) && product.status === ProductStatus.InStock;

  async function remove() {
    if (!product || !window.confirm(`Видалити «${product.title}» зі складу? Це не можна скасувати.`)) return;

    setBusy(true);
    setActionError(null);
    try {
      await deleteProduct(product.id);
      navigate('/stock', { replace: true });
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : 'Не вдалося видалити товар.');
      setBusy(false);
    }
  }

  return (
    <section>
      <Link to="/stock" className="back">← Склад</Link>
      <div className="card">
        <p className="eyebrow">{product.brand}</p>
        <h1 className="page-title">{product.title}</h1>
        <p className="price-big">{formatMoney(product.salePrice)}</p>
        <dl className="details">
          <dt>Розмір</dt><dd>{product.size}</dd>
          <dt>Категорія</dt><dd>{product.category}</dd>
          <dt>Стан</dt><dd>{product.condition === ProductCondition.New ? 'Новий' : 'Вживаний'}</dd>
          {product.sku && <><dt>Артикул</dt><dd>{product.sku}</dd></>}
          <dt>Статус</dt><dd>{product.status === ProductStatus.Sold ? 'Продано' : 'В наявності'}</dd>
          {!product.isUnique && <><dt>Вільно</dt><dd>{free} з {product.quantity} шт.</dd></>}
          {product.reservedQuantity > 0 && <><dt>Заброньовано</dt><dd>{product.reservedQuantity} шт.</dd></>}
          {isAdmin(session) && <><dt>Закупівля</dt><dd>{formatMoney(product.purchasePrice)}</dd></>}
        </dl>
      </div>
      {canOrder
        ? <Link to={`/orders/new?product=${product.id}`} className="button button-primary button-block">Продати</Link>
        : product.status === ProductStatus.InStock && <p className="message">Усе заброньовано під замовлення.</p>}
      {canManage && (
        <div className="actions actions-secondary">
          <Link to={`/stock/${product.id}/edit`} className="button button-secondary">Редагувати</Link>
          <button type="button" className="button button-danger" disabled={busy} onClick={remove}>Видалити</button>
        </div>
      )}
      {actionError && <p className="message message-error" role="alert">{actionError}</p>}
    </section>
  );
}
