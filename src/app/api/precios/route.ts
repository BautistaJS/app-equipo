import { NextResponse } from "next/server";

/** Precios de mercado para Finanzas → Inversiones. Son datos públicos: Binance (cripto) y Yahoo Finance (S&P 500). */
export async function GET() {
  const pedir = async (url: string) => {
    const r = await fetch(url, { cache: "no-store", headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    return r.json();
  };
  const precios: { BTC: number | null; UNI: number | null; SP500: number | null } = { BTC: null, UNI: null, SP500: null };
  // Si una fuente falla, la otra igual se muestra.
  await Promise.allSettled([
    pedir("https://data-api.binance.vision/api/v3/ticker/price?symbols=%5B%22BTCUSDT%22,%22UNIUSDT%22%5D").then((d: { symbol: string; price: string }[]) => {
      for (const p of d) precios[p.symbol === "BTCUSDT" ? "BTC" : "UNI"] = Number(p.price) || null;
    }),
    pedir("https://query1.finance.yahoo.com/v8/finance/chart/%5EGSPC?range=1d&interval=1d").then((d) => {
      precios.SP500 = Number(d?.chart?.result?.[0]?.meta?.regularMarketPrice) || null;
    }),
  ]);
  return NextResponse.json(precios);
}
