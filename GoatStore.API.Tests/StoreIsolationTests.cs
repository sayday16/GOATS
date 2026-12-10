using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using Xunit;

namespace GoatStore.API.Tests;

public class StoreIsolationTests : IClassFixture<TestApplicationFactory>
{
    private readonly HttpClient _client;

    public StoreIsolationTests(TestApplicationFactory factory)
    {
        _client = factory.CreateClient();
    }

    private sealed record ForeignStore(string ProductId, int SaleNumber, string SaleItemId, string Brand);

    private async Task<ForeignStore> SetUpForeignStoreAsync()
    {
        _client.UseToken(await _client.RegisterAndLoginAsync(
            ApiTestHelpers.UniqueEmail("victim"), ApiTestHelpers.OwnerRole, ApiTestHelpers.UniqueStoreName()));

        var brand = $"Brand_{Guid.NewGuid():N}";
        var productId = await CreateProductAsync(brand);
        var soldProductId = await CreateProductAsync(brand);

        var saleResponse = await _client.PostAsJsonAsync("/api/v1/sales", new
        {
            Items = new[] { new { ProductId = soldProductId, Quantity = 1 } },
            PaymentMethod = 0,
            Discount = 0m
        });
        var sale = (await saleResponse.Content.ReadFromJsonAsync<JsonObject>())!["sale"]!;

        _client.UseToken(await _client.RegisterAndLoginAsync(
            ApiTestHelpers.UniqueEmail("attacker"), ApiTestHelpers.OwnerRole, ApiTestHelpers.UniqueStoreName()));

        return new ForeignStore(productId, (int)sale["number"]!, sale["items"]![0]!["id"]!.ToString(), brand);
    }

    private async Task<string> CreateProductAsync(string brand)
    {
        var response = await _client.PostAsJsonAsync("/api/v1/products", new { Title = "Foreign", Brand = brand, Size = "M", Category = "Одяг", PurchasePrice = 50m, SalePrice = 100m });
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<JsonObject>())!["product"]!["id"]!.ToString();
    }

    private static object ProductBody(string brand) =>
        new { Title = "Hacked", Brand = brand, Size = "M", Category = "Одяг", PurchasePrice = 1m, SalePrice = 1m, IsUnique = true, Quantity = 1 };

    [Fact]
    public async Task GetProduct_OfOtherStore_ReturnsNotFound()
    {
        var foreign = await SetUpForeignStoreAsync();

        var response = await _client.GetAsync($"/api/v1/products/{foreign.ProductId}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task PutProduct_OfOtherStore_ReturnsNotFound()
    {
        var foreign = await SetUpForeignStoreAsync();

        var response = await _client.PutAsJsonAsync($"/api/v1/products/{foreign.ProductId}", ProductBody(foreign.Brand));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task DeleteProduct_OfOtherStore_ReturnsNotFound()
    {
        var foreign = await SetUpForeignStoreAsync();

        var response = await _client.DeleteAsync($"/api/v1/products/{foreign.ProductId}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task GetProducts_OtherStoreHasProducts_ReturnsEmptyList()
    {
        await SetUpForeignStoreAsync();

        var products = await _client.GetFromJsonAsync<JsonArray>("/api/v1/products");

        Assert.Empty(products!);
    }

    [Fact]
    public async Task GetFilters_OtherStoreHasBrand_DoesNotListIt()
    {
        var foreign = await SetUpForeignStoreAsync();

        var filters = await _client.GetFromJsonAsync<JsonObject>("/api/v1/products/filters");

        Assert.DoesNotContain(foreign.Brand, filters!["brands"]!.AsArray().Select(b => b!.ToString()));
    }

    [Fact]
    public async Task GetSale_OfOtherStore_ReturnsNotFound()
    {
        var foreign = await SetUpForeignStoreAsync();

        var response = await _client.GetAsync($"/api/v1/sales/{foreign.SaleNumber}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task PostReturn_OfOtherStore_ReturnsNotFound()
    {
        var foreign = await SetUpForeignStoreAsync();

        var response = await _client.PostAsJsonAsync($"/api/v1/sales/{foreign.SaleNumber}/returns",
            new { Items = new[] { new { SaleItemId = foreign.SaleItemId, Quantity = 1 } } });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task GetReportSummary_OtherStoreSold_ShowsZeroRevenue()
    {
        await SetUpForeignStoreAsync();

        var summary = await _client.GetFromJsonAsync<JsonObject>("/api/v1/reports/summary");

        Assert.Equal(0m, (decimal)summary!["monthRevenue"]!);
    }

    [Fact]
    public async Task Login_WithTokenOfOtherStoreAttached_ReturnsOk()
    {
        _client.UseToken(await _client.RegisterAndLoginAsync(
            ApiTestHelpers.UniqueEmail("first"), ApiTestHelpers.OwnerRole, ApiTestHelpers.UniqueStoreName()));
        var email = ApiTestHelpers.UniqueEmail("second");
        await _client.RegisterAndLoginAsync(email, ApiTestHelpers.OwnerRole, ApiTestHelpers.UniqueStoreName());

        var response = await _client.PostAsJsonAsync("/api/v1/auth/login", new { Email = email, ApiTestHelpers.Password });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task PostStatus_OfOtherStore_ReturnsNotFound()
    {
        var foreign = await SetUpForeignStoreAsync();

        var response = await _client.PostAsJsonAsync($"/api/v1/sales/{foreign.SaleNumber}/status", new { Status = 5 });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task GetSales_OtherStoreHasSales_ReturnsEmptyList()
    {
        await SetUpForeignStoreAsync();

        var sales = await _client.GetFromJsonAsync<JsonArray>("/api/v1/sales");

        Assert.Empty(sales!);
    }
}
