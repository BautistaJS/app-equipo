import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { leerCorteRevolution } from "@/lib/revolution";
import { sendPush } from "@/lib/push-server";

const URL_LOGIN = process.env.REVOLUTION_LOGIN_URL?.trim() || "https://revolution.postaffiliatepro.com/affiliates/login.php";
const URL_PANEL = URL_LOGIN.replace(/login\.php.*$/, "panel.php");

export function revolutionConfigurado() {
  return !!(process.env.REVOLUTION_USER && process.env.REVOLUTION_PASSWORD);
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Entra al panel de afiliados de Revolution como lo haría una persona y baja el "Detalle CSV". Solo lee. */
async function descargarCorte(): Promise<{ nombre: string; texto: string }> {
  const carpeta = await mkdtemp(join(tmpdir(), "revolution-"));
  const browser = await puppeteer.launch({
    args: chromium.args,
    executablePath: await chromium.executablePath(),
    headless: "shell",
    defaultViewport: { width: 1280, height: 900 },
  });
  try {
    const page = await browser.newPage();
    const cdp = await page.createCDPSession();
    await cdp.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: carpeta });

    await page.goto(URL_LOGIN, { waitUntil: "networkidle2", timeout: 40_000 });
    const usuario = await page.waitForSelector('input[name="username"]', { visible: true, timeout: 15_000 });
    const clave = await page.waitForSelector('input[type="password"]', { visible: true, timeout: 15_000 });
    if (!usuario || !clave) throw new Error("No encontré el formulario de ingreso de Revolution.");
    await usuario.type(process.env.REVOLUTION_USER!.trim(), { delay: 15 });
    await clave.type(process.env.REVOLUTION_PASSWORD!, { delay: 15 });
    await clave.press("Enter");

    try {
      await page.waitForFunction(() => location.pathname.includes("panel.php"), { timeout: 40_000 });
    } catch {
      const texto = await page.evaluate(() => document.body.innerText.slice(0, 300));
      throw new Error(`Revolution no dejó entrar (revisá usuario y contraseña en Vercel). Dijo: ${texto.replace(/\s+/g, " ")}`);
    }

    // Comisiones: ahí está el botón que baja el detalle de todas las cuentas.
    await page.goto(`${URL_PANEL}#Transactions-List`, { waitUntil: "domcontentloaded", timeout: 40_000 });
    const buscarBoton = () =>
      page.waitForFunction(
        () => [...document.querySelectorAll("button, a")].some((e) => /descargar detalle csv/i.test(e.textContent ?? "") && (e as HTMLElement).offsetParent !== null),
        { timeout: 60_000, polling: 1000 },
      );
    try {
      await buscarBoton();
    } catch {
      // Si el panel abrió en Inicio, se va a Comisiones con el menú.
      await page.evaluate(() => {
        location.hash = "#Transactions-List";
      });
      await buscarBoton();
    }
    await page.evaluate(() => {
      const b = [...document.querySelectorAll("button, a")].find((e) => /descargar detalle csv/i.test(e.textContent ?? "") && (e as HTMLElement).offsetParent !== null);
      (b as HTMLElement).click();
    });

    for (let i = 0; i < 40; i++) {
      await esperar(500);
      const archivos = (await readdir(carpeta)).filter((f) => f.toLowerCase().endsWith(".csv"));
      if (archivos.length > 0) {
        await esperar(500);
        return { nombre: archivos[0], texto: await readFile(join(carpeta, archivos[0]), "utf8") };
      }
    }
    throw new Error("Apreté “Descargar detalle CSV” pero no se bajó ningún archivo.");
  } finally {
    await browser.close().catch(() => {});
    await rm(carpeta, { recursive: true, force: true }).catch(() => {});
  }
}

/** Baja el corte de Revolution y lo guarda en la base (reemplaza el anterior). */
export async function sincronizarRevolution(secret: string) {
  const supabase = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
  try {
    if (!revolutionConfigurado()) throw new Error("Faltan REVOLUTION_USER y REVOLUTION_PASSWORD en Vercel.");
    const { nombre, texto } = await descargarCorte();
    const r = leerCorteRevolution(texto, nombre, "");
    if ("error" in r) throw new Error(r.error);
    const { data: avisos, error } = await supabase.rpc("revolution_guardar", { p_secret: secret, p_rows: r.cuentas });
    if (error) throw new Error(error.message);
    await sendPush(supabase, secret, avisos ?? [], "/dashboard/exness?tab=equipo").catch(() => 0);
    return { cuentas: r.cuentas.length, corte: r.corte, avisos: avisos?.length ?? 0 };
  } catch (err) {
    const mensaje = (err as Error).message;
    await supabase.rpc("revolution_registrar_error", { p_secret: secret, p_error: mensaje });
    return { error: mensaje };
  }
}
