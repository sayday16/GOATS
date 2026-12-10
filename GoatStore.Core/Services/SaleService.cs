using GoatStore.Core.DTOs;
using GoatStore.Core.Interfaces;
using GoatStore.DataAccess;
using GoatStore.DataAccess.Entities;
using Microsoft.EntityFrameworkCore;

namespace GoatStore.Core.Services
{
    internal static class SaleMath
    {
        public static decimal Subtotal(Sale sale) => sale.Items.Sum(i => i.UnitPrice * i.Quantity);

        public static decimal Total(Sale sale) => Subtotal(sale) - sale.Discount;

        public static decimal DiscountRatio(Sale sale)
        {
            var subtotal = Subtotal(sale);
            return subtotal == 0 ? 0 : (subtotal - sale.Discount) / subtotal;
        }

        public static decimal Revenue(Sale sale) =>
            Math.Round(sale.Items.Sum(i => i.UnitPrice * (i.Quantity - i.ReturnedQuantity)) * DiscountRatio(sale), 2);

        public static decimal Refunded(Sale sale) =>
            Math.Round(sale.Items.Sum(i => i.UnitPrice * i.ReturnedQuantity) * DiscountRatio(sale), 2);

        public static decimal Cost(Sale sale) =>
            sale.Items.Sum(i => i.PurchasePrice * (i.Quantity - i.ReturnedQuantity));
    }

    public class SaleService : ISaleService
    {
        private const int MaxNumberAttempts = 3;
        public const int MaxIdempotencyKeyLength = 100;
        public const int MaxCustomerNameLength = 100;
        public const int MaxCustomerPhoneLength = 30;
        public const int MaxTrackingNumberLength = 50;
        public const int MaxListSize = 200;

        private static readonly Dictionary<SaleStatus, SaleStatus[]> AllowedMoves = new()
        {
            [SaleStatus.New] = [SaleStatus.Confirmed, SaleStatus.Shipped, SaleStatus.Received, SaleStatus.Cancelled],
            [SaleStatus.Confirmed] = [SaleStatus.Shipped, SaleStatus.Received, SaleStatus.Cancelled],
            [SaleStatus.Shipped] = [SaleStatus.Received, SaleStatus.Refused]
        };

        private readonly GoatStoreDbContext _context;
        private readonly TimeProvider _timeProvider;

        public SaleService(GoatStoreDbContext context, TimeProvider timeProvider)
        {
            _context = context;
            _timeProvider = timeProvider;
        }

        public async Task<SaleResponseDto> CreateAsync(
            Guid storeId, Guid userId, CreateSaleRequestDto request, CancellationToken cancellationToken = default)
        {
            var key = request.IdempotencyKey;
            if (key is not null && (string.IsNullOrWhiteSpace(key) || key.Length > MaxIdempotencyKeyLength))
                return Fail(SaleError.Validation, $"Ключ повтору запиту має бути від 1 до {MaxIdempotencyKeyLength} символів.");

            if (await FindReplayAsync(storeId, key, cancellationToken) is { } replay)
                return replay;

            var result = await CreateNewAsync(storeId, userId, request, cancellationToken);

            if (!result.IsSuccess && result.Error == SaleError.Conflict
                && await FindReplayAsync(storeId, key, cancellationToken) is { } concurrentReplay)
                return concurrentReplay;

            return result;
        }

        private async Task<SaleResponseDto> CreateNewAsync(
            Guid storeId, Guid userId, CreateSaleRequestDto request, CancellationToken cancellationToken)
        {
            var lines = MergeLines(request.Items.Select(i => (i.ProductId, i.Quantity)));
            if (lines.Count == 0)
                return Fail(SaleError.Validation, "Чек порожній.");

            if (lines.Any(l => l.Quantity < 1))
                return Fail(SaleError.Validation, "Кількість має бути не меншою за 1.");

            if (!Enum.IsDefined(request.PaymentMethod))
                return Fail(SaleError.Validation, "Оберіть спосіб оплати: картка, готівка або накладений платіж.");

            if (!Enum.IsDefined(request.Channel))
                return Fail(SaleError.Validation, "Оберіть канал продажу.");

            if (request.Channel == SaleChannel.Store && request.PaymentMethod == PaymentMethod.CashOnDelivery)
                return Fail(SaleError.Validation, "Накладений платіж можливий лише для онлайн-замовлення.");

            if (request.Discount < 0)
                return Fail(SaleError.Validation, "Знижка не може бути від'ємною.");

            if (Clean(request.CustomerName)?.Length > MaxCustomerNameLength)
                return Fail(SaleError.Validation, $"Ім'я покупця занадто довге (максимум {MaxCustomerNameLength} символів).");

            if (Clean(request.CustomerPhone)?.Length > MaxCustomerPhoneLength)
                return Fail(SaleError.Validation, $"Телефон покупця занадто довгий (максимум {MaxCustomerPhoneLength} символів).");

            var ids = lines.Select(l => l.ProductId).ToList();
            var products = await _context.Products
                .AsNoTracking()
                .Where(p => p.StoreId == storeId && ids.Contains(p.Id))
                .ToDictionaryAsync(p => p.Id, cancellationToken);

            foreach (var line in lines)
            {
                if (!products.TryGetValue(line.ProductId, out var product))
                    return Fail(SaleError.NotFound, "Товар не знайдено.");

                if (product.IsUnique && line.Quantity > 1)
                    return Fail(SaleError.Validation, $"Товар «{product.Title}» унікальний: його можна продати лише в одному екземплярі.");
            }

            var subtotal = lines.Sum(l => products[l.ProductId].SalePrice * l.Quantity);
            if (request.Discount > subtotal)
                return Fail(SaleError.Validation, "Знижка не може перевищувати суму чека.");

            for (var attempt = 1; attempt <= MaxNumberAttempts; attempt++)
            {
                if (attempt > 1 && await FindReplayAsync(storeId, request.IdempotencyKey, cancellationToken) is { } replay)
                    return replay;

                var result = await TryCreateAsync(storeId, userId, request, lines, products, attempt < MaxNumberAttempts, cancellationToken);
                if (result is not null)
                    return result;
            }

            return Fail(SaleError.Conflict, "Не вдалося створити чек. Спробуйте ще раз.");
        }

        public async Task<SaleResponseDto> GetByNumberAsync(
            Guid storeId, int number, CancellationToken cancellationToken = default)
        {
            var sale = await LoadAsync(storeId, number, cancellationToken);

            return sale is null ? NotFound() : Success(sale, "OK");
        }

        public async Task<SaleResponseDto> ReturnAsync(
            Guid storeId, int number, ReturnSaleRequestDto request, CancellationToken cancellationToken = default)
        {
            var lines = MergeLines(request.Items.Select(i => (i.SaleItemId, i.Quantity)));
            if (lines.Count == 0)
                return Fail(SaleError.Validation, "Оберіть товари для повернення.");

            if (lines.Any(l => l.Quantity < 1))
                return Fail(SaleError.Validation, "Кількість має бути не меншою за 1.");

            var sale = await LoadAsync(storeId, number, cancellationToken);
            if (sale is null)
                return NotFound();

            if (sale.Status != SaleStatus.Received)
                return Fail(SaleError.Conflict, "Повернення можливе лише для отриманого замовлення. Неотримане замовлення скасуйте або позначте відмову.");

            var items = sale.Items.ToDictionary(i => i.Id);
            if (lines.Any(l => !items.ContainsKey(l.ProductId)))
                return Fail(SaleError.Validation, "Цього товару немає в чеку.");

            await using var transaction = await _context.Database.BeginTransactionAsync(cancellationToken);

            foreach (var line in lines)
            {
                var item = items[line.ProductId];
                var returned = await _context.SaleItems
                    .Where(i => i.Id == item.Id && i.Quantity - i.ReturnedQuantity >= line.Quantity)
                    .ExecuteUpdateAsync(setters => setters
                        .SetProperty(i => i.ReturnedQuantity, i => i.ReturnedQuantity + line.Quantity),
                        cancellationToken);

                if (returned == 0)
                {
                    await transaction.RollbackAsync(cancellationToken);
                    return Fail(SaleError.Conflict, $"Товар «{item.Product?.Title}» уже повернуто.");
                }

                await StockUpdates.RestoreAsync(_context, storeId, item.ProductId, line.Quantity, cancellationToken);
            }

            await transaction.CommitAsync(cancellationToken);

            _context.ChangeTracker.Clear();
            var updated = await LoadAsync(storeId, number, cancellationToken);

            return Success(updated!, "Повернення оформлено.");
        }

        public async Task<IReadOnlyList<SaleDto>> GetListAsync(
            Guid storeId, SaleStatus? status, CancellationToken cancellationToken = default)
        {
            var query = _context.Sales
                .AsNoTracking()
                .Include(s => s.Items).ThenInclude(i => i.Product)
                .Where(s => s.StoreId == storeId);

            if (status is { } wanted)
                query = query.Where(s => s.Status == wanted);

            var sales = await query
                .OrderByDescending(s => s.CreatedAt)
                .Take(MaxListSize)
                .ToListAsync(cancellationToken);

            return sales.Select(ToDto).ToList();
        }

        public async Task<SaleResponseDto> ChangeStatusAsync(
            Guid storeId, int number, ChangeSaleStatusRequestDto request, CancellationToken cancellationToken = default)
        {
            if (!Enum.IsDefined(request.Status))
                return Fail(SaleError.Validation, "Невідомий статус замовлення.");

            var tracking = Clean(request.TrackingNumber);
            if (tracking?.Length > MaxTrackingNumberLength)
                return Fail(SaleError.Validation, $"Номер накладної занадто довгий (максимум {MaxTrackingNumberLength} символів).");

            var sale = await LoadAsync(storeId, number, cancellationToken);
            if (sale is null)
                return NotFound();

            if (!AllowedMoves.TryGetValue(sale.Status, out var moves) || !moves.Contains(request.Status))
                return Fail(SaleError.Conflict, $"Не можна змінити статус «{StatusName(sale.Status)}» на «{StatusName(request.Status)}».");

            var now = _timeProvider.GetUtcNow().UtcDateTime;
            var receivedAt = request.Status == SaleStatus.Received ? now : sale.ReceivedAt;
            var trackingNumber = tracking ?? sale.TrackingNumber;

            await using var transaction = await _context.Database.BeginTransactionAsync(cancellationToken);

            var moved = await _context.Sales
                .Where(s => s.Id == sale.Id && s.StoreId == storeId && s.Status == sale.Status)
                .ExecuteUpdateAsync(setters => setters
                    .SetProperty(s => s.Status, request.Status)
                    .SetProperty(s => s.ReceivedAt, receivedAt)
                    .SetProperty(s => s.TrackingNumber, trackingNumber),
                    cancellationToken);

            if (moved == 0)
            {
                await transaction.RollbackAsync(cancellationToken);
                return Fail(SaleError.Conflict, "Замовлення щойно змінилося. Оновіть дані й спробуйте ще раз.");
            }

            foreach (var item in sale.Items)
            {
                var done = request.Status switch
                {
                    SaleStatus.Received => await StockUpdates.TryTakeReservedAsync(_context, storeId, item.ProductId, item.Quantity, now, cancellationToken),
                    SaleStatus.Refused or SaleStatus.Cancelled => await StockUpdates.TryReleaseAsync(_context, storeId, item.ProductId, item.Quantity, cancellationToken),
                    _ => true
                };

                if (!done)
                {
                    await transaction.RollbackAsync(cancellationToken);
                    return Fail(SaleError.Conflict, $"Не вдалося оновити залишок товару «{item.Product?.Title}»: бронь не знайдено.");
                }
            }

            await transaction.CommitAsync(cancellationToken);

            _context.ChangeTracker.Clear();
            var updated = await LoadAsync(storeId, number, cancellationToken);

            return Success(updated!, $"Статус змінено на «{StatusName(request.Status)}».");
        }

        public static string StatusName(SaleStatus status) => status switch
        {
            SaleStatus.New => "Нове",
            SaleStatus.Confirmed => "Підтверджене",
            SaleStatus.Shipped => "Відправлене",
            SaleStatus.Received => "Отримане",
            SaleStatus.Refused => "Відмова",
            SaleStatus.Cancelled => "Скасоване",
            _ => status.ToString()
        };

        private static string? Clean(string? value)
        {
            var trimmed = value?.Trim();
            return string.IsNullOrEmpty(trimmed) ? null : trimmed;
        }

        private async Task<SaleResponseDto?> TryCreateAsync(
            Guid storeId, Guid userId, CreateSaleRequestDto request, List<(Guid ProductId, int Quantity)> lines,
            Dictionary<Guid, Product> products, bool canRetry, CancellationToken cancellationToken)
        {
            var soldAt = _timeProvider.GetUtcNow().UtcDateTime;
            var isStoreSale = request.Channel == SaleChannel.Store;

            await using var transaction = await _context.Database.BeginTransactionAsync(cancellationToken);

            foreach (var line in lines)
            {
                var taken = isStoreSale
                    ? await StockUpdates.TryTakeAsync(_context, storeId, line.ProductId, line.Quantity, soldAt, cancellationToken)
                    : await StockUpdates.TryReserveAsync(_context, storeId, line.ProductId, line.Quantity, cancellationToken);
                if (!taken)
                {
                    await transaction.RollbackAsync(cancellationToken);
                    var title = products[line.ProductId].Title;
                    return Fail(SaleError.Conflict, products[line.ProductId].IsUnique
                        ? $"Товар «{title}» уже продано або заброньовано."
                        : $"Недостатньо вільного товару «{title}» на складі.");
                }
            }

            var lastNumber = await _context.Sales
                .Where(s => s.StoreId == storeId)
                .MaxAsync(s => (int?)s.Number, cancellationToken) ?? 0;

            var sale = new Sale
            {
                StoreId = storeId,
                SoldByUserId = userId,
                Number = lastNumber + 1,
                PaymentMethod = request.PaymentMethod,
                Discount = request.Discount,
                CreatedAt = soldAt,
                Channel = request.Channel,
                Status = isStoreSale ? SaleStatus.Received : SaleStatus.New,
                ReceivedAt = isStoreSale ? soldAt : null,
                CustomerName = Clean(request.CustomerName),
                CustomerPhone = Clean(request.CustomerPhone),
                IdempotencyKey = request.IdempotencyKey,
                Items = lines.Select(l => new SaleItem
                {
                    ProductId = l.ProductId,
                    Quantity = l.Quantity,
                    UnitPrice = products[l.ProductId].SalePrice,
                    PurchasePrice = products[l.ProductId].PurchasePrice
                }).ToList()
            };

            _context.Sales.Add(sale);

            try
            {
                await _context.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
            }
            catch (DbUpdateException) when (canRetry)
            {
                await transaction.RollbackAsync(cancellationToken);
                _context.ChangeTracker.Clear();
                return null;
            }

            _context.ChangeTracker.Clear();
            var saved = await LoadAsync(storeId, sale.Number, cancellationToken);

            return Success(saved!, isStoreSale ? "Чек сформовано." : "Замовлення створено, товар заброньовано.");
        }

        private async Task<SaleResponseDto?> FindReplayAsync(Guid storeId, string? key, CancellationToken cancellationToken)
        {
            if (key is null)
                return null;

            var number = await _context.Sales
                .Where(s => s.StoreId == storeId && s.IdempotencyKey == key)
                .Select(s => (int?)s.Number)
                .FirstOrDefaultAsync(cancellationToken);

            if (number is null)
                return null;

            var sale = await LoadAsync(storeId, number.Value, cancellationToken);
            var replay = Success(sale!, "Цей чек уже сформовано раніше.");
            replay.IsReplay = true;
            return replay;
        }

        private Task<Sale?> LoadAsync(Guid storeId, int number, CancellationToken cancellationToken) =>
            _context.Sales
                .AsNoTracking()
                .Include(s => s.Items).ThenInclude(i => i.Product)
                .FirstOrDefaultAsync(s => s.StoreId == storeId && s.Number == number, cancellationToken);

        private static List<(Guid ProductId, int Quantity)> MergeLines(IEnumerable<(Guid Id, int Quantity)> lines) =>
            lines.GroupBy(l => l.Id)
                .Select(g => (g.Key, g.Sum(l => l.Quantity)))
                .ToList();

        private static SaleDto ToDto(Sale sale) => new()
        {
            Id = sale.Id,
            Number = sale.Number,
            Channel = sale.Channel,
            Status = sale.Status,
            PaymentMethod = sale.PaymentMethod,
            Subtotal = SaleMath.Subtotal(sale),
            Discount = sale.Discount,
            Total = SaleMath.Total(sale),
            RefundedTotal = SaleMath.Refunded(sale),
            CreatedAt = sale.CreatedAt,
            ReceivedAt = sale.ReceivedAt,
            CustomerName = sale.CustomerName,
            CustomerPhone = sale.CustomerPhone,
            TrackingNumber = sale.TrackingNumber,
            Items = sale.Items.OrderBy(i => i.Product?.Title).ThenBy(i => i.Id).Select(i => new SaleItemDto
            {
                Id = i.Id,
                ProductId = i.ProductId,
                Title = i.Product?.Title ?? string.Empty,
                Sku = i.Product?.Sku,
                Quantity = i.Quantity,
                ReturnedQuantity = i.ReturnedQuantity,
                UnitPrice = i.UnitPrice
            }).ToList()
        };

        private static SaleResponseDto NotFound() =>
            Fail(SaleError.NotFound, "Чек не знайдено.");

        private static SaleResponseDto Fail(SaleError error, string message) => new()
        {
            IsSuccess = false,
            Error = error,
            Message = message
        };

        private static SaleResponseDto Success(Sale sale, string message) => new()
        {
            IsSuccess = true,
            Message = message,
            Sale = ToDto(sale)
        };
    }
}
