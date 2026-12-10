const money = new Intl.NumberFormat('uk-UA', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const dateTime = new Intl.DateTimeFormat('uk-UA', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export const formatMoney = (value: number) => `${money.format(value).replace(/\s/g, ' ')} грн`;

export const formatDateTime = (utc: string) => dateTime.format(new Date(utc.endsWith('Z') ? utc : `${utc}Z`));

export const freeQuantity = (product: { quantity: number; reservedQuantity: number }) =>
  Math.max(0, product.quantity - product.reservedQuantity);
