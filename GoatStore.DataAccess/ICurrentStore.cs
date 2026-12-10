namespace GoatStore.DataAccess
{
    public interface ICurrentStore
    {
        Guid? StoreId { get; }
    }
}
