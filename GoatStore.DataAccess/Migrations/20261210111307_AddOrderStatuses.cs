using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace GoatStore.DataAccess.Migrations
{
    public partial class AddOrderStatuses : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "CustomerName",
                table: "Sales",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CustomerPhone",
                table: "Sales",
                type: "character varying(30)",
                maxLength: 30,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "ReceivedAt",
                table: "Sales",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Status",
                table: "Sales",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "Received");

            migrationBuilder.AddColumn<string>(
                name: "TrackingNumber",
                table: "Sales",
                type: "character varying(50)",
                maxLength: 50,
                nullable: true);

            migrationBuilder.Sql("UPDATE \"Sales\" SET \"ReceivedAt\" = \"CreatedAt\";");
            migrationBuilder.Sql("UPDATE \"Sales\" SET \"Channel\" = 'Store' WHERE \"Channel\" = 'Каса';");

            migrationBuilder.CreateIndex(
                name: "IX_Sales_StoreId_Status",
                table: "Sales",
                columns: new[] { "StoreId", "Status" });
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("UPDATE \"Sales\" SET \"Channel\" = 'Каса' WHERE \"Channel\" = 'Store';");

            migrationBuilder.DropIndex(
                name: "IX_Sales_StoreId_Status",
                table: "Sales");

            migrationBuilder.DropColumn(
                name: "CustomerName",
                table: "Sales");

            migrationBuilder.DropColumn(
                name: "CustomerPhone",
                table: "Sales");

            migrationBuilder.DropColumn(
                name: "ReceivedAt",
                table: "Sales");

            migrationBuilder.DropColumn(
                name: "Status",
                table: "Sales");

            migrationBuilder.DropColumn(
                name: "TrackingNumber",
                table: "Sales");
        }
    }
}
