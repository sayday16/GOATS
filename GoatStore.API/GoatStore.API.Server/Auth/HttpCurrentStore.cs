using System.Security.Claims;
using GoatStore.DataAccess;

namespace GoatStore.API.Server.Auth
{
    public sealed class HttpCurrentStore(IHttpContextAccessor httpContextAccessor) : ICurrentStore
    {
        public Guid? StoreId =>
            Guid.TryParse(httpContextAccessor.HttpContext?.User.FindFirstValue(GoatClaims.StoreId), out var storeId)
                ? storeId
                : null;
    }
}
