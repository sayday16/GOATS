using System.Net;
using Microsoft.AspNetCore.Hosting;
using Xunit;

namespace GoatStore.API.Tests;

public sealed class WebClientHostingTests : IClassFixture<TestApplicationFactory>, IDisposable
{
    private const string IndexMarker = "<div id=\"root\"></div>";

    private readonly string _webRoot = Directory.CreateTempSubdirectory("goatstore-web-").FullName;
    private readonly HttpClient _client;

    public WebClientHostingTests(TestApplicationFactory factory)
    {
        File.WriteAllText(Path.Combine(_webRoot, "index.html"), IndexMarker);
        _client = factory
            .WithWebHostBuilder(builder => builder.UseSetting(WebHostDefaults.WebRootKey, _webRoot))
            .CreateClient();
    }

    public void Dispose()
    {
        _client.Dispose();
        Directory.Delete(_webRoot, recursive: true);
    }

    [Fact]
    public async Task Get_ClientRoute_ReturnsIndexHtml()
    {
        var body = await _client.GetStringAsync("/orders/7");

        Assert.Equal(IndexMarker, body);
    }

    [Fact]
    public async Task Get_Root_ReturnsIndexHtml()
    {
        var body = await _client.GetStringAsync("/");

        Assert.Equal(IndexMarker, body);
    }

    [Fact]
    public async Task Get_UnknownApiPath_ReturnsNotFound()
    {
        var response = await _client.GetAsync("/api/v1/nothing-here");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }
}
