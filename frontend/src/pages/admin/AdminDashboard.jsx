import { useCallback, useEffect, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { api, money } from "../../lib/api";
import { ProductsAdmin } from "./ProductsAdmin";
import { OrdersAdmin } from "./OrdersAdmin";
import { QuotesAdmin } from "./QuotesAdmin";
import { PromosAdmin } from "./PromosAdmin";
import { AlertSettings } from "./AlertSettings";
import { TermsAdmin } from "./TermsAdmin";
import { ShippingAdmin } from "./ShippingAdmin";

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
      <h1 className="mt-3 font-display text-3xl font-extrabold uppercase tracking-tight min-[400px]:text-4xl sm:text-5xl">Dashboard</h1>
      <div className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-5">
        {cards.map(([label, value, id], i) => (
          <div key={id} className={`${i === 0 ? "col-span-2 lg:col-span-1 " : ""}min-w-0 rounded-2xl border border-white/[0.06] bg-[#10131B] p-5 sm:p-6`} data-testid={id}>
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-white/40">{label}</p>
            <p className="mt-3 truncate font-display text-2xl font-extrabold sm:text-3xl" title={String(value)}>{value}</p>
          </div>
        ))}
      </div>
      <Tabs defaultValue="products" className="mt-12">
        <TabsList className="flex h-auto w-full max-w-full justify-start overflow-x-auto rounded-full border border-white/10 bg-transparent p-1 sm:inline-flex sm:w-auto">
          <TabsTrigger value="products" className="rounded-full px-6 data-[state=active]:bg-white data-[state=active]:text-black" data-testid="admin-tab-products">Products</TabsTrigger>
          <TabsTrigger value="orders" className="rounded-full px-6 data-[state=active]:bg-white data-[state=active]:text-black" data-testid="admin-tab-orders">Orders</TabsTrigger>
          <TabsTrigger value="quotes" className="rounded-full px-6 data-[state=active]:bg-white data-[state=active]:text-black" data-testid="admin-tab-quotes">
            Quotes{stats?.pending_quotes > 0 && <span className="ml-2 rounded-full bg-[#FFB800] px-1.5 font-mono text-[10px] text-black" data-testid="pending-quotes-badge">{stats.pending_quotes}</span>}
          </TabsTrigger>
          <TabsTrigger value="promos" className="rounded-full px-6 data-[state=active]:bg-white data-[state=active]:text-black" data-testid="admin-tab-promos">Discounts</TabsTrigger>
          <TabsTrigger value="shipping" className="rounded-full px-6 data-[state=active]:bg-white data-[state=active]:text-black" data-testid="admin-tab-shipping">Shipping</TabsTrigger>
          <TabsTrigger value="terms" className="rounded-full px-6 data-[state=active]:bg-white data-[state=active]:text-black" data-testid="admin-tab-terms">Terms</TabsTrigger>
        </TabsList>
        <TabsContent value="products" className="mt-8"><ProductsAdmin onChange={loadStats} /></TabsContent>
        <TabsContent value="orders" className="mt-8"><OrdersAdmin onChange={loadStats} /></TabsContent>
        <TabsContent value="quotes" className="mt-8"><AlertSettings /><QuotesAdmin onChange={loadStats} /></TabsContent>
        <TabsContent value="promos" className="mt-8"><PromosAdmin /></TabsContent>
        <TabsContent value="shipping" className="mt-8"><ShippingAdmin /></TabsContent>
        <TabsContent value="terms" className="mt-8"><TermsAdmin /></TabsContent>
      </Tabs>
    </div>
  );
}
