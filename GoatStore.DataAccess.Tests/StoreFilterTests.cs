using GoatStore.DataAccess.Entities;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace GoatStore.DataAccess.Tests;

public sealed class StoreFilterTests : IDisposable
{
    private readonly SqliteConnection _connection;
    private readonly DbContextOptions<GoatStoreDbContext> _options;
    private readonly Guid _ownStoreId;
    private readonly Guid _otherStoreId;

    public StoreFilterTests()
    {
        _connection = new SqliteConnection("DataSource=:memory:");
        _connection.Open();
        _options = new DbContextOptionsBuilder<GoatStoreDbContext>().UseSqlite(_connection).Options;

        using var context = new GoatStoreDbContext(_options);
        context.Database.EnsureCreated();
        _ownStoreId = Seed(context, "own");
        _otherStoreId = Seed(context, "other");
    }

    [Fact]
    public async Task Products_WithCurrentStore_ReturnsOnlyOwnStore()
    {
        using var context = CreateContext(_ownStoreId);

        var storeIds = await context.Products.Select(p => p.StoreId).Distinct().ToListAsync();

        Assert.Equal([_ownStoreId], storeIds);
    }

    [Fact]
    public async Task Users_WithCurrentStore_ReturnsOnlyOwnStore()
    {
        using var context = CreateContext(_ownStoreId);

        var storeIds = await context.Users.Select(u => u.StoreId).Distinct().ToListAsync();

        Assert.Equal([_ownStoreId], storeIds);
    }

    [Fact]
    public async Task Sales_WithCurrentStore_ReturnsOnlyOwnStore()
    {
        using var context = CreateContext(_ownStoreId);

        var storeIds = await context.Sales.Select(s => s.StoreId).Distinct().ToListAsync();

        Assert.Equal([_ownStoreId], storeIds);
    }

    [Fact]
    public async Task SaleItems_WithCurrentStore_ReturnsOnlyOwnStore()
    {
        using var context = CreateContext(_ownStoreId);

        var storeIds = await context.SaleItems.Select(i => i.Sale!.StoreId).Distinct().ToListAsync();

        Assert.Equal([_ownStoreId], storeIds);
    }

    [Fact]
    public async Task ExecuteUpdate_ProductOfOtherStore_ChangesNothing()
    {
        using var context = CreateContext(_ownStoreId);

        var updated = await context.Products
            .Where(p => p.StoreId == _otherStoreId)
            .ExecuteUpdateAsync(setters => setters.SetProperty(p => p.Title, "hacked"));

        Assert.Equal(0, updated);
    }

    [Fact]
    public async Task Products_WithoutCurrentStore_ReturnsAllStores()
    {
        using var context = CreateContext(null);

        var count = await context.Products.Select(p => p.StoreId).Distinct().CountAsync();

        Assert.Equal(2, count);
    }

    private GoatStoreDbContext CreateContext(Guid? storeId) => new(_options, new FixedCurrentStore(storeId));

    private static Guid Seed(GoatStoreDbContext context, string name)
    {
        var store = new Store { Name = name, NormalizedName = name };
        var user = new User { Email = $"{name}@test.com", PasswordHash = "hash", Role = UserRole.Admin, Store = store };
        var product = new Product { Title = name, Brand = "Brand", Size = "M", Category = "Одяг", Store = store };
        var sale = new Sale
        {
            Number = 1,
            Store = store,
            SoldBy = user,
            Items = [new SaleItem { Product = product, Quantity = 1, UnitPrice = 100m }]
        };

        context.AddRange(store, user, product, sale);
        context.SaveChanges();
        return store.Id;
    }

    public void Dispose() => _connection.Dispose();

    private sealed class FixedCurrentStore(Guid? storeId) : ICurrentStore
    {
        public Guid? StoreId => storeId;
    }
}
