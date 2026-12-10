import { PaymentMethod, SaleChannel, SaleStatus } from '../api/types';

export const statusNames: Record<SaleStatus, string> = {
  [SaleStatus.New]: 'Нове',
  [SaleStatus.Confirmed]: 'Підтверджене',
  [SaleStatus.Shipped]: 'Відправлене',
  [SaleStatus.Received]: 'Отримане',
  [SaleStatus.Refused]: 'Відмова',
  [SaleStatus.Cancelled]: 'Скасоване'
};

export const statusActions: Record<SaleStatus, string> = {
  [SaleStatus.New]: 'Нове',
  [SaleStatus.Confirmed]: 'Підтвердити',
  [SaleStatus.Shipped]: 'Відправлено',
  [SaleStatus.Received]: 'Отримано',
  [SaleStatus.Refused]: 'Відмова',
  [SaleStatus.Cancelled]: 'Скасувати'
};

export const channelNames: Record<SaleChannel, string> = {
  [SaleChannel.Store]: 'Каса',
  [SaleChannel.Olx]: 'OLX',
  [SaleChannel.Instagram]: 'Instagram',
  [SaleChannel.Shafa]: 'Шафа',
  [SaleChannel.Other]: 'Інше'
};

export const paymentNames: Record<PaymentMethod, string> = {
  [PaymentMethod.Card]: 'Картка',
  [PaymentMethod.Cash]: 'Готівка',
  [PaymentMethod.CashOnDelivery]: 'Накладений платіж'
};

export const onlineChannels: SaleChannel[] = [SaleChannel.Olx, SaleChannel.Instagram, SaleChannel.Shafa, SaleChannel.Other];

const allowedMoves: Partial<Record<SaleStatus, SaleStatus[]>> = {
  [SaleStatus.New]: [SaleStatus.Confirmed, SaleStatus.Shipped, SaleStatus.Received, SaleStatus.Cancelled],
  [SaleStatus.Confirmed]: [SaleStatus.Shipped, SaleStatus.Received, SaleStatus.Cancelled],
  [SaleStatus.Shipped]: [SaleStatus.Received, SaleStatus.Refused]
};

export const nextStatuses = (status: SaleStatus): SaleStatus[] => allowedMoves[status] ?? [];

export const isOpen = (status: SaleStatus) => nextStatuses(status).length > 0;
