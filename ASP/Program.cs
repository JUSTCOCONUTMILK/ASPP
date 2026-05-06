using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;
using UltimateFinancePro.Models;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddDbContext<FinanceDbContext>(options => options.UseSqlite("Data Source=finance.db"));
builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme)
    .AddCookie(options => {
        options.LoginPath = "/";
        options.Events.OnRedirectToLogin = context => {
            context.Response.StatusCode = 401;
            return Task.CompletedTask;
        };
    });
builder.Services.AddAuthorization();

var app = builder.Build();

app.UseDefaultFiles();
app.UseStaticFiles();
app.UseAuthentication();
app.UseAuthorization();

app.MapPost("/api/auth/register", async (User user, FinanceDbContext db) => {
    if (await db.Users.AnyAsync(u => u.Email == user.Email)) return Results.BadRequest("User exists");
    db.Users.Add(user);
    await db.SaveChangesAsync();
    return Results.Ok();
});

app.MapPost("/api/auth/login", async (User user, FinanceDbContext db, HttpContext context) => {
    var dbUser = await db.Users.FirstOrDefaultAsync(u => u.Email == user.Email && u.Password == user.Password);
    if (dbUser == null) return Results.Unauthorized();

    var claims = new List<Claim> { 
        new Claim(ClaimTypes.Name, dbUser.FullName),
        new Claim(ClaimTypes.Email, dbUser.Email),
        new Claim("UserId", dbUser.Id.ToString())
    };
    var claimsIdentity = new ClaimsIdentity(claims, CookieAuthenticationDefaults.AuthenticationScheme);
    await context.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme, new ClaimsPrincipal(claimsIdentity));
    return Results.Ok(new { dbUser.FullName, dbUser.Email });
});

app.MapPost("/api/auth/logout", async (HttpContext context) => {
    await context.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
    return Results.Ok();
});

app.MapGet("/api/auth/me", (HttpContext context) => {
    if (context.User.Identity?.IsAuthenticated == true) {
        return Results.Ok(new { 
            FullName = context.User.Identity.Name,
            Email = context.User.FindFirst(ClaimTypes.Email)?.Value
        });
    }
    return Results.Unauthorized();
});

app.MapGet("/api/accounts", async (FinanceDbContext db) => await db.Accounts.ToListAsync());
app.MapPost("/api/accounts", async (Account acc, FinanceDbContext db) => {
    db.Accounts.Add(acc);
    await db.SaveChangesAsync();
    return Results.Ok(acc);
});
app.MapDelete("/api/accounts/{id}", async (int id, FinanceDbContext db) => {
    var acc = await db.Accounts.FindAsync(id);
    if (acc == null) return Results.NotFound();
    db.Accounts.Remove(acc);
    await db.SaveChangesAsync();
    return Results.Ok();
});

app.MapGet("/api/transactions", async (FinanceDbContext db) => 
    await db.Transactions.OrderByDescending(t => t.Date).ToListAsync());

app.MapPost("/api/transactions", async (Transaction t, FinanceDbContext db) => {
    t.Date = DateTime.Now;
    db.Transactions.Add(t);

    var acc = await db.Accounts.FindAsync(t.AccountId);
    if (acc != null) {
        if (t.Type == "Income") acc.Balance += t.Amount;
        else if (t.Type == "Expense") acc.Balance -= t.Amount;
        else if (t.Type == "Transfer" && t.GoalId.HasValue) {var goal = await db.Goals.FindAsync(t.GoalId.Value);
            if (goal != null) {
                acc.Balance -= t.Amount;
                goal.CurrentAmount += t.Amount;
            }
        }
    }

    await db.SaveChangesAsync();
    return Results.Ok(t);
});

app.MapDelete("/api/transactions/{id}", async (int id, FinanceDbContext db) => {
    var t = await db.Transactions.FindAsync(id);
    if (t == null) return Results.NotFound();

    var acc = await db.Accounts.FindAsync(t.AccountId);
    if (acc != null) {
        if (t.Type == "Income") acc.Balance -= t.Amount;
        else acc.Balance += t.Amount;
    }

    db.Transactions.Remove(t);
    await db.SaveChangesAsync();
    return Results.Ok();
});


app.MapGet("/api/budgets", async (FinanceDbContext db) => await db.Budgets.ToListAsync());
app.MapPost("/api/budgets", async (Budget b, FinanceDbContext db) => {
    db.Budgets.Add(b);
    await db.SaveChangesAsync();
    return Results.Ok(b);
});

app.MapGet("/api/goals", async (FinanceDbContext db) => await db.Goals.ToListAsync());
app.MapPost("/api/goals", async (Goal g, FinanceDbContext db) => {
    db.Goals.Add(g);
    await db.SaveChangesAsync();
    return Results.Ok(g);
});
app.MapGet("/api/currency/rates", () => Results.Ok(new {
    baseCurrency = "USD",
    rates = new Dictionary<string, double> {
        {"USD", 1.0}, {"EUR", 0.92}, {"RUB", 91.50}, {"GBP", 0.79}, {"KZT", 450.0}, {"CNY", 7.15}, {"AZN", 1.70}
    }
}));

using (var scope = app.Services.CreateScope()) {
    var db = scope.ServiceProvider.GetRequiredService<FinanceDbContext>();
    db.Database.EnsureCreated();
    if (!db.Accounts.Any()) {
        db.Accounts.Add(new Account { Name = "Main Wallet", Type = "Cash", Balance = 1000, Currency = "USD" });
        db.SaveChanges();
    }
}

app.Run();

namespace UltimateFinancePro.Models {
    public class User {
        public int Id { get; set; }
        public string FullName { get; set; } = "";
        public string Email { get; set; } = "";
        public string Password { get; set; } = "";
    }
    public class Account {
        public int Id { get; set; }
        public string Name { get; set; } = "";
        public string Type { get; set; } = "";
        public decimal Balance { get; set; }
        public string Currency { get; set; } = "USD";
    }
    public class Transaction {
        public int Id { get; set; }
        public decimal Amount { get; set; }
        public string Category { get; set; } = "Other";
        public string Type { get; set; } = "Expense"; 
        public string Description { get; set; } = "";
        public DateTime Date { get; set; }
        public int AccountId { get; set; }
        public int? GoalId { get; set; }
    }
    public class Budget {
        public int Id { get; set; }
        public string Category { get; set; } = "";
        public decimal Limit { get; set; }
        public decimal Spent { get; set; }
    }
    public class Goal {
        public int Id { get; set; }
        public string Name { get; set; } = "";
        public decimal TargetAmount { get; set; }
        public decimal CurrentAmount { get; set; }
    }
    public class FinanceDbContext : DbContext {
        public FinanceDbContext(DbContextOptions<FinanceDbContext> options) : base(options) { }
        public DbSet<User> Users => Set<User>();
        public DbSet<Account> Accounts => Set<Account>();
        public DbSet<Transaction> Transactions => Set<Transaction>();
        public DbSet<Budget> Budgets => Set<Budget>();
        public DbSet<Goal> Goals => Set<Goal>();
    }
}
