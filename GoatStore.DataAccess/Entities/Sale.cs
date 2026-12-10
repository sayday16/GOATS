namespace GoatStore.DataAccess.Entities
{
    public enum PaymentMethod
    {
        Card,
        Cash,
        CashOnDelivery
    }

    public enum SaleChannel
    {
        Store,
        Olx,
        Instagram,
        Shafa,
        Other
    }

    public enum SaleStatus
    {
        New,
        Confirmed,
        Shipped,
        Received,
        Refused,
        Cancelled
    }

    public class Sale
    {
        public Guid Id { get; set; }
        public int Number { get; set; }
        public SaleChannel Channel { get; set; } = SaleChannel.Store;
        public SaleStatus Status { get; set; } = SaleStatus.Received;
        public PaymentMethod PaymentMethod { get; set; }
        public decimal Discount { get; set; }
        public DateTime CreatedAt { get; set; }
        public DateTime? ReceivedAt { get; set; }
        public string? CustomerName { get; set; }
        public string? CustomerPhone { get; set; }
        public string? TrackingNumber { get; set; }
        public string? IdempotencyKey { get; set; }
        public Guid StoreId { get; set; }
        public Store? Store { get; set; }
        public Guid SoldByUserId { get; set; }
        public User? SoldBy { get; set; }
        public List<SaleItem> Items { get; set; } = new();
    }

    public class SaleItem
    {
        public Guid Id { get; set; }
        public Guid SaleId { get; set; }
        public Sale? Sale { get; set; }
        public Guid ProductId { get; set; }
        public Product? Product { get; set; }
        public int Quantity { get; set; }
        public int ReturnedQuantity { get; set; }
        public decimal UnitPrice { get; set; }
        public decimal PurchasePrice { get; set; }
    }
}
