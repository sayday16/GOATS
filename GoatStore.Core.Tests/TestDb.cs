using GoatStore.DataAccess;
using GoatStore.DataAccess.Entities;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace GoatStore.Core.Tests
{
    public sealed class TestDb : IDisposable
    {
        private readonly SqliteConnection _connection;
        private readonly DbContextOptions<GoatStoreDbContext> _options;

        public TestDb()
        {
            _connection = new SqliteConnection("DataSource=:memory:");
            _connection.Open();
            _connection.CreateFunction("lower", (string? value) => value?.ToLowerInvariant());

            _options = new DbContextOptionsBuilder<GoatStoreDbContext>()
                .UseSqlite(_connection)
                .Options;

            using var context = CreateContext();
            context.Database.EnsureCreated();
        }

        public GoatStoreDbContext CreateContext() => new(_options);

        public GoatStoreDbContext CreateContext(Guid? currentStoreId) => new(_options, new FixedCurrentStore(currentStoreId));

        public GoatStoreDbContext CreateContext(IInterceptor interceptor) =>
            new(new DbContextOptionsBuilder<GoatStoreDbContext>(_options).AddInterceptors(interceptor).Options);

        public Store AddStore(string name = "Test Store", string? storePassword = null)
        {
            using var context = CreateContext();
            var store = new Store
            {
                Name = name,
                NormalizedName = name.ToLowerInvariant(),
                StorePasswordHash = storePassword is null
                    ? "not-a-real-hash"
                    : BCrypt.Net.BCrypt.HashPassword(storePassword)
            };
            context.Stores.Add(store);
            context.SaveChanges();
            return store;
        }

        public Product AddProduct(Guid storeId, string title = "Test Product", ProductStatus status = ProductStatus.InStock,
            string brand = "Test Brand", string category = "Одяг", string? sku = null)
        {
            using var context = CreateContext();
            var product = new Product
            {
                Title = title,
                Brand = brand,
                Size = "M",
                Category = category,
                Sku = sku,
                PurchasePrice = 100m,
                SalePrice = 250m,
                Status = status,
                Quantity = status == ProductStatus.Sold ? 0 : 1,
                SoldDate = status == ProductStatus.Sold ? new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) : null,
                StoreId = storeId
            };
            context.Products.Add(product);
            context.SaveChanges();
            return product;
        }

        public User AddUser(Guid storeId, string email = "user@test.com", string password = "password123", UserRole role = UserRole.Seller)
        {
            using var context = CreateContext();
            var user = new User
            {
                Email = email,
                PasswordHash = BCrypt.Net.BCrypt.HashPassword(password),
                Role = role,
                StoreId = storeId
            };
            context.Users.Add(user);
            context.SaveChanges();
            return user;
        }

        public void Dispose() => _connection.Dispose();
    }

    public sealed class FixedCurrentStore(Guid? storeId) : ICurrentStore
    {
        public Guid? StoreId => storeId;
    }

    public sealed class FixedTimeProvider(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;
    }

    public sealed class BeforeCommandInterceptor(string commandStart, Action action) : DbCommandInterceptor
    {
        private bool _done;

        public override ValueTask<InterceptionResult<int>> NonQueryExecutingAsync(
            System.Data.Common.DbCommand command, CommandEventData eventData, InterceptionResult<int> result,
            CancellationToken cancellationToken = default)
        {
            if (!_done && command.CommandText.TrimStart().StartsWith(commandStart, StringComparison.OrdinalIgnoreCase))
            {
                _done = true;
                action();
            }

            return base.NonQueryExecutingAsync(command, eventData, result, cancellationToken);
        }
    }

    // Виконує дію один раз перед першим SaveChanges: так імітуємо інший запит, що встиг записати дані раніше
    public sealed class BeforeSaveInterceptor(Action action) : SaveChangesInterceptor
    {
        private bool _done;

        public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
            DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
        {
            if (!_done)
            {
                _done = true;
                action();
            }

            return base.SavingChangesAsync(eventData, result, cancellationToken);
        }
    }
}
