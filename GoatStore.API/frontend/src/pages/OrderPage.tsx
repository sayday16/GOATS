import { useCallback, useState } from 'react';
import { Link, useParams } from 'react-router';
import { changeOrderStatus, getSale } from '../api/endpoints';
import { SaleStatus, type Sale } from '../api/types';
import { Message } from '../components/Layout';
import { formatDateTime, formatMoney } from '../format';
import { channelNames, nextStatuses, paymentNames, statusActions, statusNames } from '../orders/labels';
import { useLoad } from '../useLoad';

export function OrderPage() {
  const { number = '' } = useParams();
  const saleNumber = Number(number);
  const load = useCallback((signal: AbortSignal) => getSale(saleNumber, signal), [saleNumber]);
  const { data, error, loading } = useLoad(load);
  const [updated, setUpdated] = useState<Sale | null>(null);
  const [tracking, setTracking] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const sale = updated ?? data?.sale;
  if (!Number.isInteger(saleNumber) || saleNumber < 1) return <Message error="Невірний номер замовлення." />;
  if (!sale) return <Message error={error} loading={loading} />;

  const moves = nextStatuses(sale.status);

  async function move(status: SaleStatus) {
    if (status === SaleStatus.Cancelled && !window.confirm('Скасувати замовлення? Бронь буде знято.')) return;

    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      const result = await changeOrderStatus(saleNumber, status, tracking);
      if (result.sale) setUpdated(result.sale);
      setNotice(result.message);
      setTracking('');
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : 'Не вдалося змінити статус.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <Link to="/orders" className="back">← Замовлення</Link>
      <div className="card">
        <p className="eyebrow">{channelNames[sale.channel]} · {formatDateTime(sale.createdAt)}</p>
        <h1 className="page-title">Замовлення №{sale.number}</h1>
        <span className={`badge badge-status-${sale.status}`}>{statusNames[sale.status]}</span>
        <dl className="details">
          {sale.customerName && <><dt>Покупець</dt><dd>{sale.customerName}</dd></>}
          {sale.customerPhone && <><dt>Телефон</dt><dd><a href={`tel:${sale.customerPhone}`}>{sale.customerPhone}</a></dd></>}
          <dt>Оплата</dt><dd>{paymentNames[sale.paymentMethod]}</dd>
          {sale.trackingNumber && <><dt>Накладна</dt><dd>{sale.trackingNumber}</dd></>}
          {sale.receivedAt && <><dt>Отримано</dt><dd>{formatDateTime(sale.receivedAt)}</dd></>}
        </dl>
        <ul className="items">
          {sale.items.map(item => (
            <li key={item.id}>
              <span>{item.title}{item.quantity > 1 ? ` × ${item.quantity}` : ''}</span>
              <span>{formatMoney(item.unitPrice * item.quantity)}</span>
            </li>
          ))}
          {sale.discount > 0 && <li className="items-muted"><span>Знижка</span><span>−{formatMoney(sale.discount)}</span></li>}
          <li className="items-total"><span>Разом</span><span>{formatMoney(sale.total)}</span></li>
        </ul>
      </div>

      {moves.length > 0 && (
        <div className="card form">
          {moves.includes(SaleStatus.Shipped) && (
            <label>
              Номер накладної
              <input inputMode="numeric" value={tracking} onChange={e => setTracking(e.target.value)} placeholder="Необов'язково" />
            </label>
          )}
          <div className="actions">
            {moves.map(status => (
              <button
                key={status}
                type="button"
                disabled={busy}
                className={status === SaleStatus.Cancelled || status === SaleStatus.Refused ? 'button button-danger' : 'button button-primary'}
                onClick={() => move(status)}
              >
                {statusActions[status]}
              </button>
            ))}
          </div>
        </div>
      )}
      {actionError && <p className="message message-error" role="alert">{actionError}</p>}
      {notice && <p className="message message-ok" role="status">{notice}</p>}
    </section>
  );
}
