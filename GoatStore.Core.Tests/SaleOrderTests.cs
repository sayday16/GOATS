using GoatStore.Core.DTOs;
using GoatStore.Core.Services;
using GoatStore.DataAccess;
using GoatStore.DataAccess.Entities;
using Microsoft.EntityFrameworkCore;

namespace GoatStore.Core.Tests
{
    public sealed class SaleOrderTests : IDisposable
    {
        private static readonly DateTimeOffset Now = new(2026, 12, 10, 12, 0, 0, TimeSpan.Zero);

        private readonly TestDb _db = new();
        private readonly Store _store;
        private readonly User _user;

        public SaleOrderTests()
        {
            _store = _db.AddStore();
            _user = _db.AddUser(_store.Id);
        }

        public void Dispose() => _db.Dispose();

        private SaleService CreateService() => new(_db.CreateContext(), new FixedTimeProvider(Now));

        private TResult Query<TResult>(Func<GoatStoreDbContext, TResult> query)
        {
            using var context = _db.CreateContext();
            return query(context);
        }

        private Product StoredProduct(Guid id) => Query(c => c.Products.Single(p => p.Id == id));

        private Product AddStocked(int quantity)
        {
            using var context = _db.CreateContext();
            var product = new Product
            {
                Title = "Футболка",
                Brand = "Nike",
                Size = "M",
                Category = "Одяг",
                PurchasePrice = 100m,
                SalePrice = 250m,
                IsUnique = false,
                Quantity = quantity,
                StoreId = _store.Id
            };
            context.Products.Add(product);
            context.SaveChanges();
            return product;
        }

        private Task<SaleResponseDto> OrderAsync(Product product, SaleChannel channel = SaleChannel.Olx,
            PaymentMethod payment = PaymentMethod.Card, string? customerName = null, int quantity = 1) =>
            CreateService().CreateAsync(_store.Id, _user.Id, new CreateSaleRequestDto
            {
                Items = [new CreateSaleItemDto { ProductId = product.Id, Quantity = quantity }],
                Channel = channel,
                PaymentMethod = payment,
                CustomerName = customerName
            });

        private Task<SaleResponseDto> MoveAsync(int number, SaleStatus status, string? tracking = null, Guid? storeId = null) =>
            CreateService().ChangeStatusAsync(storeId ?? _store.Id, number,
                new ChangeSaleStatusRequestDto { Status = status, TrackingNumber = tracking });

        private async Task<(Product Product, int Number)> OpenOrderAsync()
        {
            var product = _db.AddProduct(_store.Id);
            var order = await OrderAsync(product);
            return (product, order.Sale!.Number);
        }

        private async Task<(Product Product, int Number)> ShippedOrderAsync()
        {
            var (product, number) = await OpenOrderAsync();
            await MoveAsync(number, SaleStatus.Shipped);
            return (product, number);
        }

        [Fact]
        public async Task CreateAsync_OnlineChannel_StatusIsNew()
        {
            var result = await OrderAsync(_db.AddProduct(_store.Id));

            Assert.Equal(SaleStatus.New, result.Sale!.Status);
        }

        [Fact]
        public async Task CreateAsync_OnlineChannel_ReservesProduct()
        {
            var product = _db.AddProduct(_store.Id);

            await OrderAsync(product);

            Assert.Equal(1, StoredProduct(product.Id).ReservedQuantity);
        }

        [Fact]
        public async Task CreateAsync_OnlineChannel_KeepsQuantity()
        {
            var product = _db.AddProduct(_store.Id);

            await OrderAsync(product);

            Assert.Equal(1, StoredProduct(product.Id).Quantity);
        }

        [Fact]
        public async Task CreateAsync_OnlineChannel_ProductStaysInStock()
        {
            var product = _db.AddProduct(_store.Id);

            await OrderAsync(product);

            Assert.Equal(ProductStatus.InStock, StoredProduct(product.Id).Status);
        }

        [Fact]
        public async Task CreateAsync_OnlineChannel_HasNoReceivedAt()
        {
            var result = await OrderAsync(_db.AddProduct(_store.Id));

            Assert.Null(result.Sale!.ReceivedAt);
        }

        [Fact]
        public async Task CreateAsync_ReservedUniqueProduct_SecondOrderReturnsConflict()
        {
            var product = _db.AddProduct(_store.Id);
            await OrderAsync(product);

            var second = await OrderAsync(product, SaleChannel.Instagram);

            Assert.Equal(SaleError.Conflict, second.Error);
        }

        [Fact]
        public async Task CreateAsync_StoreSaleOfReservedProduct_ReturnsConflict()
        {
            var product = _db.AddProduct(_store.Id);
            await OrderAsync(product);

            var storeSale = await OrderAsync(product, SaleChannel.Store);

            Assert.Equal(SaleError.Conflict, storeSale.Error);
        }

        [Fact]
        public async Task CreateAsync_PartlyReservedStock_SellsTheRest()
        {
            var product = AddStocked(3);
            await OrderAsync(product, quantity: 2);

            var storeSale = await OrderAsync(product, SaleChannel.Store);

            Assert.True(storeSale.IsSuccess);
        }

        [Fact]
        public async Task CreateAsync_StoreChannel_StatusIsReceived()
        {
            var result = await OrderAsync(_db.AddProduct(_store.Id), SaleChannel.Store);

            Assert.Equal(SaleStatus.Received, result.Sale!.Status);
        }

        [Fact]
        public async Task CreateAsync_StoreChannel_SetsReceivedAt()
        {
            var result = await OrderAsync(_db.AddProduct(_store.Id), SaleChannel.Store);

            Assert.Equal(Now.UtcDateTime, result.Sale!.ReceivedAt);
        }

        [Fact]
        public async Task CreateAsync_CashOnDeliveryAtStore_ReturnsValidationError()
        {
            var result = await OrderAsync(_db.AddProduct(_store.Id), SaleChannel.Store, PaymentMethod.CashOnDelivery);

            Assert.Equal(SaleError.Validation, result.Error);
        }

        [Fact]
        public async Task CreateAsync_CashOnDeliveryOnline_Succeeds()
        {
            var result = await OrderAsync(_db.AddProduct(_store.Id), SaleChannel.Olx, PaymentMethod.CashOnDelivery);

            Assert.True(result.IsSuccess);
        }

        [Fact]
        public async Task CreateAsync_UnknownChannel_ReturnsValidationError()
        {
            var result = await OrderAsync(_db.AddProduct(_store.Id), (SaleChannel)99);

            Assert.Equal(SaleError.Validation, result.Error);
        }

        [Fact]
        public async Task CreateAsync_CustomerName_SavedTrimmed()
        {
            await OrderAsync(_db.AddProduct(_store.Id), customerName: "  Олена  ");

            Assert.Equal("Олена", Query(c => c.Sales.Single().CustomerName));
        }

        [Fact]
        public async Task CreateAsync_CustomerNameTooLong_ReturnsValidationError()
        {
            var result = await OrderAsync(_db.AddProduct(_store.Id),
                customerName: new string('a', SaleService.MaxCustomerNameLength + 1));

            Assert.Equal(SaleError.Validation, result.Error);
        }

        [Fact]
        public async Task ChangeStatusAsync_NewToConfirmed_SavesStatus()
        {
            var (_, number) = await OpenOrderAsync();

            await MoveAsync(number, SaleStatus.Confirmed);

            Assert.Equal(SaleStatus.Confirmed, Query(c => c.Sales.Single().Status));
        }

        [Fact]
        public async Task ChangeStatusAsync_ToReceived_TakesStock()
        {
            var (product, number) = await ShippedOrderAsync();

            await MoveAsync(number, SaleStatus.Received);

            Assert.Equal(0, StoredProduct(product.Id).Quantity);
        }

        [Fact]
        public async Task ChangeStatusAsync_ToReceived_MarksProductSold()
        {
            var (product, number) = await ShippedOrderAsync();

            await MoveAsync(number, SaleStatus.Received);

            Assert.Equal(ProductStatus.Sold, StoredProduct(product.Id).Status);
        }

        [Fact]
        public async Task ChangeStatusAsync_ToReceived_ClearsReservation()
        {
            var (product, number) = await ShippedOrderAsync();

            await MoveAsync(number, SaleStatus.Received);

            Assert.Equal(0, StoredProduct(product.Id).ReservedQuantity);
        }

        [Fact]
        public async Task ChangeStatusAsync_ToReceived_SetsReceivedAt()
        {
            var (_, number) = await ShippedOrderAsync();

            var result = await MoveAsync(number, SaleStatus.Received);

            Assert.Equal(Now.UtcDateTime, result.Sale!.ReceivedAt);
        }

        [Fact]
        public async Task ChangeStatusAsync_NewToReceived_Succeeds()
        {
            var (_, number) = await OpenOrderAsync();

            var result = await MoveAsync(number, SaleStatus.Received);

            Assert.True(result.IsSuccess);
        }

        [Fact]
        public async Task ChangeStatusAsync_Cancelled_ReleasesReservation()
        {
            var (product, number) = await OpenOrderAsync();

            await MoveAsync(number, SaleStatus.Cancelled);

            Assert.Equal(0, StoredProduct(product.Id).ReservedQuantity);
        }

        [Fact]
        public async Task ChangeStatusAsync_Cancelled_ProductCanBeSoldAgain()
        {
            var (product, number) = await OpenOrderAsync();
            await MoveAsync(number, SaleStatus.Cancelled);

            var storeSale = await OrderAsync(product, SaleChannel.Store);

            Assert.True(storeSale.IsSuccess);
        }

        [Fact]
        public async Task ChangeStatusAsync_ShippedToRefused_ReleasesReservation()
        {
            var (product, number) = await ShippedOrderAsync();

            await MoveAsync(number, SaleStatus.Refused);

            Assert.Equal(0, StoredProduct(product.Id).ReservedQuantity);
        }

        [Fact]
        public async Task ChangeStatusAsync_ShippedToRefused_KeepsQuantity()
        {
            var (product, number) = await ShippedOrderAsync();

            await MoveAsync(number, SaleStatus.Refused);

            Assert.Equal(1, StoredProduct(product.Id).Quantity);
        }

        [Fact]
        public async Task ChangeStatusAsync_NewToRefused_ReturnsConflict()
        {
            var (_, number) = await OpenOrderAsync();

            var result = await MoveAsync(number, SaleStatus.Refused);

            Assert.Equal(SaleError.Conflict, result.Error);
        }

        [Fact]
        public async Task ChangeStatusAsync_ShippedToCancelled_ReturnsConflict()
        {
            var (_, number) = await ShippedOrderAsync();

            var result = await MoveAsync(number, SaleStatus.Cancelled);

            Assert.Equal(SaleError.Conflict, result.Error);
        }

        [Fact]
        public async Task ChangeStatusAsync_StoreSaleToCancelled_ReturnsConflict()
        {
            var sale = await OrderAsync(_db.AddProduct(_store.Id), SaleChannel.Store);

            var result = await MoveAsync(sale.Sale!.Number, SaleStatus.Cancelled);

            Assert.Equal(SaleError.Conflict, result.Error);
        }

        [Fact]
        public async Task ChangeStatusAsync_NotAllowedMove_KeepsReservation()
        {
            var (product, number) = await OpenOrderAsync();

            await MoveAsync(number, SaleStatus.Refused);

            Assert.Equal(1, StoredProduct(product.Id).ReservedQuantity);
        }

        [Fact]
        public async Task ChangeStatusAsync_WithTrackingNumber_SavesIt()
        {
            var (_, number) = await OpenOrderAsync();

            await MoveAsync(number, SaleStatus.Shipped, " 20450000000000 ");

            Assert.Equal("20450000000000", Query(c => c.Sales.Single().TrackingNumber));
        }

        [Fact]
        public async Task ChangeStatusAsync_WithoutTrackingNumber_KeepsPrevious()
        {
            var (_, number) = await OpenOrderAsync();
            await MoveAsync(number, SaleStatus.Shipped, "20450000000000");

            await MoveAsync(number, SaleStatus.Received);

            Assert.Equal("20450000000000", Query(c => c.Sales.Single().TrackingNumber));
        }

        [Fact]
        public async Task ChangeStatusAsync_TrackingNumberTooLong_ReturnsValidationError()
        {
            var (_, number) = await OpenOrderAsync();

            var result = await MoveAsync(number, SaleStatus.Shipped, new string('1', SaleService.MaxTrackingNumberLength + 1));

            Assert.Equal(SaleError.Validation, result.Error);
        }

        [Fact]
        public async Task ChangeStatusAsync_UnknownStatus_ReturnsValidationError()
        {
            var (_, number) = await OpenOrderAsync();

            var result = await MoveAsync(number, (SaleStatus)99);

            Assert.Equal(SaleError.Validation, result.Error);
        }

        [Fact]
        public async Task ChangeStatusAsync_UnknownNumber_ReturnsNotFound()
        {
            var result = await MoveAsync(404, SaleStatus.Confirmed);

            Assert.Equal(SaleError.NotFound, result.Error);
        }

        [Fact]
        public async Task ChangeStatusAsync_OrderOfOtherStore_ReturnsNotFound()
        {
            var (_, number) = await OpenOrderAsync();
            var otherStore = _db.AddStore("Other Store");

            var result = await MoveAsync(number, SaleStatus.Confirmed, storeId: otherStore.Id);

            Assert.Equal(SaleError.NotFound, result.Error);
        }

        [Fact]
        public async Task ChangeStatusAsync_ChangedMeanwhile_ReturnsConflict()
        {
            var (_, number) = await OpenOrderAsync();
            var interceptor = new BeforeCommandInterceptor("UPDATE", () =>
            {
                using var other = _db.CreateContext();
                other.Sales.ExecuteUpdate(setters => setters.SetProperty(s => s.Status, SaleStatus.Confirmed));
            });
            var service = new SaleService(_db.CreateContext(interceptor), new FixedTimeProvider(Now));

            var result = await service.ChangeStatusAsync(_store.Id, number, new ChangeSaleStatusRequestDto { Status = SaleStatus.Cancelled });

            Assert.Equal(SaleError.Conflict, result.Error);
        }

        [Fact]
        public async Task ReturnAsync_OpenOrder_ReturnsConflict()
        {
            var (_, number) = await OpenOrderAsync();
            var itemId = Query(c => c.SaleItems.Single().Id);

            var result = await CreateService().ReturnAsync(_store.Id, number,
                new ReturnSaleRequestDto { Items = [new ReturnItemDto { SaleItemId = itemId }] });

            Assert.Equal(SaleError.Conflict, result.Error);
        }

        [Fact]
        public async Task GetListAsync_StatusFilter_ReturnsOnlyThatStatus()
        {
            await OpenOrderAsync();
            await OrderAsync(_db.AddProduct(_store.Id), SaleChannel.Store);

            var list = await CreateService().GetListAsync(_store.Id, SaleStatus.New);

            Assert.Single(list);
        }

        [Fact]
        public async Task GetListAsync_NoFilter_ReturnsAll()
        {
            await OpenOrderAsync();
            await OrderAsync(_db.AddProduct(_store.Id), SaleChannel.Store);

            var list = await CreateService().GetListAsync(_store.Id, null);

            Assert.Equal(2, list.Count);
        }

        [Fact]
        public async Task GetListAsync_OtherStoreOrders_NotIncluded()
        {
            await OpenOrderAsync();
            var otherStore = _db.AddStore("Other Store");

            var list = await CreateService().GetListAsync(otherStore.Id, null);

            Assert.Empty(list);
        }

        [Fact]
        public async Task GetSummaryAsync_OpenOrder_NotCountedInRevenue()
        {
            await OpenOrderAsync();

            var summary = await new ReportService(_db.CreateContext(), new FixedTimeProvider(Now)).GetSummaryAsync(_store.Id);

            Assert.Equal(0m, summary.MonthRevenue);
        }

        [Fact]
        public async Task GetSummaryAsync_ReceivedOrder_CountedInRevenue()
        {
            var (_, number) = await OpenOrderAsync();
            await MoveAsync(number, SaleStatus.Received);

            var summary = await new ReportService(_db.CreateContext(), new FixedTimeProvider(Now)).GetSummaryAsync(_store.Id);

            Assert.Equal(250m, summary.MonthRevenue);
        }

        [Fact]
        public async Task UpdateProduct_QuantityBelowReserved_ReturnsConflict()
        {
            var product = AddStocked(3);
            await OrderAsync(product, quantity: 2);
            var request = new SaveProductRequestDto
            {
                Title = "Футболка", Brand = "Nike", Size = "M", Category = "Одяг",
                PurchasePrice = 100m, SalePrice = 250m, IsUnique = false, Quantity = 1
            };

            var result = await new ProductService(_db.CreateContext(), new FixedTimeProvider(Now)).UpdateAsync(_store.Id, product.Id, request);

            Assert.Equal(ProductError.Conflict, result.Error);
        }
    }
}
