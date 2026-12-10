import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { createProduct, getProduct, getProductFilters, updateProduct } from '../api/endpoints';
import { ProductCondition, ProductStatus, type Product, type ProductFilterOptions } from '../api/types';
import { isAdmin } from '../auth/session';
import { useSession } from '../auth/useSession';
import { Message } from '../components/Layout';
import { useLoad } from '../useLoad';

interface Fields {
  title: string;
  brand: string;
  size: string;
  category: string;
  condition: ProductCondition;
  sku: string;
  purchasePrice: string;
  salePrice: string;
  isUnique: boolean;
  quantity: string;
}

const emptyFields: Fields = {
  title: '',
  brand: '',
  size: '',
  category: '',
  condition: ProductCondition.Used,
  sku: '',
  purchasePrice: '',
  salePrice: '',
  isUnique: true,
  quantity: '1'
};

const fromProduct = (product: Product): Fields => ({
  title: product.title,
  brand: product.brand,
  size: product.size,
  category: product.category,
  condition: product.condition,
  sku: product.sku ?? '',
  purchasePrice: String(product.purchasePrice),
  salePrice: String(product.salePrice),
  isUnique: product.isUnique,
  quantity: String(product.quantity)
});

const parseNumber = (value: string) => Number(value.replace(/\s/g, '').replace(',', '.'));

const noFilters = (): Promise<ProductFilterOptions> => Promise.resolve({ categories: [], brands: [] });

export function ProductFormPage() {
  const { id } = useParams();
  const session = useSession();
  const navigate = useNavigate();
  const isEdit = id !== undefined;

  const loadProduct = useCallback(
    (signal: AbortSignal) => (id ? getProduct(id, signal) : Promise.resolve(null)),
    [id]
  );
  const product = useLoad(loadProduct);
  const loadFilters = useCallback((signal: AbortSignal) => getProductFilters(signal).catch(noFilters), []);
  const filters = useLoad(loadFilters);

  const [fields, setFields] = useState<Fields>(emptyFields);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const existing = product.data?.product ?? null;

  useEffect(() => {
    if (existing) setFields(fromProduct(existing));
  }, [existing]);

  if (!isAdmin(session)) return <Navigate to="/stock" replace />;
  if (isEdit && !existing) return <Message error={product.error} loading={product.loading} />;
  if (existing?.status === ProductStatus.Sold) return <Message error="Проданий товар не можна змінювати." />;

  const set = <K extends keyof Fields>(key: K, value: Fields[K]) => setFields(current => ({ ...current, [key]: value }));

  function validate(): string | null {
    if (!fields.title.trim()) return 'Вкажіть назву товару.';
    if (!fields.brand.trim()) return 'Вкажіть бренд.';
    if (!fields.size.trim()) return 'Вкажіть розмір.';
    if (!fields.category.trim()) return 'Вкажіть категорію.';
    if (!fields.salePrice.trim() || Number.isNaN(parseNumber(fields.salePrice))) return 'Вкажіть ціну продажу.';
    if (fields.purchasePrice.trim() && Number.isNaN(parseNumber(fields.purchasePrice))) return 'Ціна закупівлі має бути числом.';
    if (!fields.isUnique && !(Number.isInteger(parseNumber(fields.quantity)) && parseNumber(fields.quantity) >= 1)) return 'Кількість має бути цілим числом від 1.';
    return null;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }

    const request = {
      title: fields.title.trim(),
      brand: fields.brand.trim(),
      size: fields.size.trim(),
      category: fields.category.trim(),
      condition: fields.condition,
      sku: fields.sku.trim() || undefined,
      purchasePrice: fields.purchasePrice.trim() ? parseNumber(fields.purchasePrice) : 0,
      salePrice: parseNumber(fields.salePrice),
      isUnique: fields.isUnique,
      quantity: fields.isUnique ? 1 : parseNumber(fields.quantity),
      version: existing?.version
    };

    setBusy(true);
    setError(null);
    try {
      const result = existing ? await updateProduct(existing.id, request) : await createProduct(request);
      if (!result.product) {
        setError(result.message || 'Не вдалося зберегти товар.');
        return;
      }
      navigate(`/stock/${result.product.id}`, { replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не вдалося зберегти товар.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <Link to={existing ? `/stock/${existing.id}` : '/stock'} className="back">← {existing ? 'Картка речі' : 'Склад'}</Link>
      <h1 className="page-title">{isEdit ? 'Редагувати річ' : 'Нова річ'}</h1>
      <form className="form" onSubmit={submit} noValidate>
        <div className="card form">
          <label>
            Назва
            <input value={fields.title} maxLength={200} onChange={e => set('title', e.target.value)} placeholder="Худі Carhartt Chase" />
          </label>
          <label>
            Бренд
            <input value={fields.brand} maxLength={100} list="brand-options" onChange={e => set('brand', e.target.value)} autoComplete="off" />
          </label>
          <datalist id="brand-options">
            {filters.data?.brands.map(brand => <option key={brand} value={brand} />)}
          </datalist>
          <label>
            Категорія
            <input value={fields.category} maxLength={100} list="category-options" onChange={e => set('category', e.target.value)} autoComplete="off" />
          </label>
          <datalist id="category-options">
            {filters.data?.categories.map(category => <option key={category} value={category} />)}
          </datalist>
          <div className="form-row">
            <label>
              Розмір
              <input value={fields.size} maxLength={30} onChange={e => set('size', e.target.value)} placeholder="M, 42, One size" />
            </label>
            <label>
              Артикул
              <input value={fields.sku} maxLength={50} onChange={e => set('sku', e.target.value)} placeholder="Необов'язково" />
            </label>
          </div>
          <fieldset className="chips">
            <legend>Стан</legend>
            <button type="button" className={fields.condition === ProductCondition.Used ? 'chip chip-active' : 'chip'} onClick={() => set('condition', ProductCondition.Used)}>Вживаний</button>
            <button type="button" className={fields.condition === ProductCondition.New ? 'chip chip-active' : 'chip'} onClick={() => set('condition', ProductCondition.New)}>Новий</button>
          </fieldset>
        </div>

        <div className="card form">
          <div className="form-row">
            <label>
              Ціна продажу, грн
              <input inputMode="decimal" value={fields.salePrice} onChange={e => set('salePrice', e.target.value)} />
            </label>
            <label>
              Закупівля, грн
              <input inputMode="decimal" value={fields.purchasePrice} onChange={e => set('purchasePrice', e.target.value)} placeholder="0" />
            </label>
          </div>
          <label className="checkbox">
            <input type="checkbox" checked={fields.isUnique} onChange={e => set('isUnique', e.target.checked)} />
            Унікальна річ (один екземпляр)
          </label>
          {!fields.isUnique && (
            <label>
              Кількість, шт.
              <input inputMode="numeric" value={fields.quantity} onChange={e => set('quantity', e.target.value)} />
            </label>
          )}
        </div>

        {error && <p className="message message-error" role="alert">{error}</p>}
        <button type="submit" className="button button-primary button-block" disabled={busy}>
          {busy ? 'Зберігаємо…' : isEdit ? 'Зберегти зміни' : 'Додати на склад'}
        </button>
      </form>
    </section>
  );
}
