import { useCallback, useEffect, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { api, money } from "../../lib/api";
import { ProductsAdmin } from "./ProductsAdmin";
import { OrdersAdmin } from "./OrdersAdmin";
import { QuotesAdmin } from "./QuotesAdmin";

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const loadStats = useCallback(() => api.get("/admin/stats").then(({ data }) => setStats(data)), []);
  useEffect(() => { loadStats(); }, [loadStats]);

  const cards = stats ? [
    ["Revenue", money(stats.revenue), "stat-revenue"],
    ["Paid orders", stats.paid_orders, "stat-orders"],
    ["To print", stats.in_production, "stat-production"],
    ["Products", stats.products, "stat-products"],
    ["Customers", stats.customers, "stat-customers"],
  ] : [];

  return (
    <div className="mx-auto max-w-[1400px] px-5 pt-12 md:px-10" data-testid="admin-dashboard">
      <p className="eyebrow text-[#00F0FF]">Store owner</p>
      <h1 className="mt-3 font-display text-4xl font-extrabold uppercase tracking-tight sm:text-5xl">Dashboard</h1>
      <div className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-5">
        {cards.map(([label, value, id]) => (
          <div key={id} className="rounded-2xl border border-white/[0.06] bg-[#10131B] p-6" data-testid={id}>
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-white/40">{label}</p>
            <p className="mt-3 font-display text-3xl font-extrabold">{value}</p>
          </div>
        ))}
      </div>
      <Tabs defaultValue="products" className="mt-12">
        <TabsList className="rounded-full border border-white/10 bg-transparent p-1">
          <TabsTrigger value="products" className="rounded-full px-6 data-[state=active]:bg-white data-[state=active]:text-black" data-testid="admin-tab-products">Products</TabsTrigger>
          <TabsTrigger value="orders" className="rounded-full px-6 data-[state=active]:bg-white data-[state=active]:text-black" data-testid="admin-tab-orders">Orders</TabsTrigger>
          <TabsTrigger value="quotes" className="rounded-full px-6 data-[state=active]:bg-white data-[state=active]:text-black" data-testid="admin-tab-quotes">
            Quotes{stats?.pending_quotes > 0 && <span className="ml-2 rounded-full bg-[#FFB800] px-1.5 font-mono text-[10px] text-black" data-testid="pending-quotes-badge">{stats.pending_quotes}</span>}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="products" className="mt-8"><ProductsAdmin onChange={loadStats} /></TabsContent>
        <TabsContent value="orders" className="mt-8"><OrdersAdmin onChange={loadStats} /></TabsContent>
        <TabsContent value="quotes" className="mt-8"><QuotesAdmin onChange={loadStats} /></TabsContent>
      </Tabs>
    </div>
  );
}
