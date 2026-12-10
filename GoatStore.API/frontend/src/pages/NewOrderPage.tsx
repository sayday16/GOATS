import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { changeOrderStatus, createOrder, getProduct, getProducts } from '../api/endpoints';
import { PaymentMethod, ProductStatus, SaleChannel, SaleStatus, type Product } from '../api/types';
import { Message } from '../components/Layout';
import { formatMoney, freeQuantity } from '../format';
import { channelNames, onlineChannels, paymentNames } from '../orders/labels';

interface Line {
  product: Product;
  quantity: number;
}

export function NewOrderPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const preselected = params.get('product');
  const idempotencyKey = useMemo(() => crypto.randomUUID(), []);

  const [lines, setLines] = useState<Line[]>([]);
  const [search, setSearch] = useState('');
  const [found, setFound] = useState<Product[]>([]);
  const [channel, setChannel] = useState<SaleChannel>(SaleChannel.Olx);
  const [payment, setPayment] = useState<PaymentMethod>(PaymentMethod.CashOnDelivery);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [discount, setDiscount] = useState('');
  const [alreadyReceived, setAlreadyReceived] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const addProduct = useCallback((product: Product) => {
    setLines(current => current.some(l => l.product.id === product.id) ? current : [...current, { product, quantity: 1 }]);
    setSearch('');
    setFound([]);
  }, []);

  useEffect(() => {
    if (!preselected) return;
    const controller = new AbortController();
    getProduct(preselected, controller.signal)
      .then(result => { if (result.product) addProduct(result.product); })
      .catch(() => undefined);
    return () => controller.abort();
  }, [preselected, addProduct]);

  useEffect(() => {
    if (search.trim().length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      getProducts({ search, status: ProductStatus.InStock }, controller.signal)
        .then(products => setFound(products.filter(p => freeQuantity(p) > 0).slice(0, 8)))
        .catch(() => undefined);
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [search]);

  const subtotal = lines.reduce((sum, line) => sum + line.product.salePrice * line.quantity, 0);
  const discountValue = Number(discount.replace(',', '.')) || 0;

  function setQuantity(id: string, quantity: number) {
    setLines(current => current.map(l => l.product.id === id ? { ...l, quantity } : l));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (lines.length === 0) {
      setError('Додайте хоча б одну річ.');
      return;
    }
    if (discountValue < 0 || discountValue > subtotal) {
      setError('Знижка має бути від 0 до суми замовлення.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const result = await createOrder({
        items: lines.map(l => ({ productId: l.product.id, quantity: l.quantity })),
        channel,
        paymentMethod: payment,
        discount: discountValue,
        customerName: customerName.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined
      }, idempotencyKey);

      const number = result.sale?.number;
      if (number === undefined) {
        setError(result.message || 'Не вдалося створити замовлення.');
        return;
      }
      if (alreadyReceived && result.sale?.status === SaleStatus.New) await changeOrderStatus(number, SaleStatus.Received);
      navigate(`/orders/${number}`, { replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не вдалося створити замовлення.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <Link to="/orders" className="back">← Замовлення</Link>
      <h1 className="page-title">Нове замовлення</h1>
      <form className="form" onSubmit={submit} noValidate>
        <div className="card form">
          <label>
            Річ зі складу
            <input type="search" value={search} onChange={e => { setSearch(e.target.value); if (e.target.value.trim().length < 2) setFound([]); }} placeholder="Почніть вводити назву, бренд або артикул" />
          </label>
          {found.length > 0 && (
            <ul className="list list-compact" aria-label="Знайдені речі">
              {found.map(product => (
                <li key={product.id}>
                  <button type="button" className="row" onClick={() => addProduct(product)}>
                    <span className="row-main">
                      <span className="row-title">{product.title}</span>
                      <span className="row-sub">{product.brand} · {product.size}</span>
                    </span>
                    <span className="row-price">{formatMoney(product.salePrice)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {lines.length === 0
            ? <Message empty="Ще нічого не додано." />
            : (
              <ul className="items">
                {lines.map(line => (
                  <li key={line.product.id}>
                    <span>{line.product.title}</span>
                    {!line.product.isUnique && (
                      <input
                        className="qty"
                        type="number"
                        min={1}
                        max={freeQuantity(line.product)}
                        aria-label={`Кількість ${line.product.title}`}
                        value={line.quantity}
                        onChange={e => setQuantity(line.product.id, Math.max(1, Math.min(freeQuantity(line.product), Number(e.target.value) || 1)))}
                      />
                    )}
                    <span>{formatMoney(line.product.salePrice * line.quantity)}</span>
                    <button type="button" className="link-button" aria-label={`Прибрати ${line.product.title}`} onClick={() => setLines(c => c.filter(l => l.product.id !== line.product.id))}>✕</button>
                  </li>
                ))}
                <li className="items-total"><span>Разом</span><span>{formatMoney(Math.max(0, subtotal - discountValue))}</span></li>
              </ul>
            )}
        </div>

        <div className="card form">
          <fieldset className="chips">
            <legend>Канал</legend>
            {onlineChannels.map(value => (
              <button key={value} type="button" className={channel === value ? 'chip chip-active' : 'chip'} onClick={() => setChannel(value)}>
                {channelNames[value]}
              </button>
            ))}
          </fieldset>
          <fieldset className="chips">
            <legend>Оплата</legend>
            {[PaymentMethod.CashOnDelivery, PaymentMethod.Card, PaymentMethod.Cash].map(value => (
              <button key={value} type="button" className={payment === value ? 'chip chip-active' : 'chip'} onClick={() => setPayment(value)}>
                {paymentNames[value]}
              </button>
            ))}
          </fieldset>
          <label>
            Покупець
            <input value={customerName} maxLength={100} onChange={e => setCustomerName(e.target.value)} autoComplete="off" />
          </label>
          <label>
            Телефон
            <input type="tel" value={customerPhone} maxLength={30} onChange={e => setCustomerPhone(e.target.value)} autoComplete="off" />
          </label>
          <label>
            Знижка, грн
            <input inputMode="decimal" value={discount} onChange={e => setDiscount(e.target.value)} placeholder="0" />
          </label>
          <label className="checkbox">
            <input type="checkbox" checked={alreadyReceived} onChange={e => setAlreadyReceived(e.target.checked)} />
            Покупець уже отримав і оплатив
          </label>
        </div>

        {error && <p className="message message-error" role="alert">{error}</p>}
        <button type="submit" className="button button-primary button-block" disabled={busy}>
          {busy ? 'Зберігаємо…' : 'Створити замовлення'}
        </button>
      </form>
    </section>
  );
}
