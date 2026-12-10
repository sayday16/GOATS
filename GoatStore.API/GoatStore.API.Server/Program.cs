using GoatStore.API.Server.Auth;
using GoatStore.API.Server.Errors;
using GoatStore.API.Server.Logging;
using GoatStore.API.Server.Products;
using GoatStore.API.Server.Reports;
using GoatStore.API.Server.Sales;
using GoatStore.Core.Interfaces;
using GoatStore.Core.Services;
using GoatStore.DataAccess;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

builder.AddServiceDefaults();
builder.AddGoatLogging();

builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<ApiExceptionHandler>();
builder.Services.Configure<Microsoft.AspNetCore.Routing.RouteHandlerOptions>(options => options.ThrowOnBadRequest = true);

var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
    ?? throw new InvalidOperationException(
        "Не задано ConnectionStrings:DefaultConnection. Задайте його через dotnet user-secrets (див. README).");

builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ICurrentStore, HttpCurrentStore>();
builder.Services.AddDbContext<GoatStoreDbContext>(options => options.UseNpgsql(connectionString));
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<IProductService, ProductService>();
builder.Services.AddScoped<ISaleService, SaleService>();
builder.Services.AddScoped<IReportService, ReportService>();
builder.Services.AddGoatAuth(builder.Configuration, builder.Environment);

var app = builder.Build();

app.UseGoatRequestLogging();
app.UseExceptionHandler();
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapAuthEndpoints();
app.MapProductEndpoints();
app.MapSaleEndpoints();
app.MapReportEndpoints();
app.MapDefaultEndpoints();
app.UseFileServer();
app.MapFallbackToFile("{*path:regex(^(?!api/).*$)}", "index.html");

if (!app.Environment.IsEnvironment("Testing"))
{
    await app.WarmUpAuthAsync();
}

app.Run();
public partial class Program { }
