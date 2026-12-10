import { useCallback } from 'react';
import { Link, useSearchParams } from 'react-router';
import { getSales } from '../api/endpoints';
import { SaleStatus } from '../api/types';
import { Message } from '../components/Layout';
import { formatDateTime, formatMoney } from '../format';
import { channelNames, statusNames } from '../orders/labels';
import { useLoad } from '../useLoad';

const tabs: { label: string; status?: SaleStatus }[] = [
  { label: 'Нові', status: SaleStatus.New },
  { label: 'Підтверджені', status: SaleStatus.Confirmed },
  { label: 'Відправлені', status: SaleStatus.Shipped },
  { label: 'Отримані', status: SaleStatus.Received },
  { label: 'Усі' }
];

function parseStatus(value: string | null): SaleStatus | undefined {
  if (value === 'all') return undefined;
  const number = Number(value);
  return tabs.some(t => t.status === number) && value !== null ? (number as SaleStatus) : SaleStatus.New;
}

export function OrdersPage() {
  const [params, setParams] = useSearchParams();
  const status = parseStatus(params.get('status'));
  const load = useCallback((signal: AbortSignal) => getSales(status, signal), [status]);
  const { data, error, loading } = useLoad(load);

  return (
    <section>
      <h1 className="page-title">Замовлення</h1>
      <div className="chips chips-scroll">
        {tabs.map(tab => (
          <button
            key={tab.label}
            type="button"
            className={tab.status === status ? 'chip chip-active' : 'chip'}
            onClick={() => setParams({ status: tab.status === undefined ? 'all' : String(tab.status) }, { replace: true })}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <Message error={error} loading={loading && !data} empty={data?.length === 0 ? 'Замовлень немає.' : null} />
      <ul className="list">
        {data?.map(sale => (
          <li key={sale.id}>
            <Link to={`/orders/${sale.number}`} className="row">
              <span className="row-main">
                <span className="row-title">№{sale.number}{sale.customerName ? ` · ${sale.customerName}` : ''}</span>
                <span className="row-sub">
                  {channelNames[sale.channel]} · {formatDateTime(sale.createdAt)} · {sale.items.map(i => i.title).join(', ')}
                </span>
              </span>
              <span className="row-side">
                <span className="row-price">{formatMoney(sale.total)}</span>
                <span className={`badge badge-status-${sale.status}`}>{statusNames[sale.status]}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
