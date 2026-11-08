// Tarayıcı duman testi: sitemap'teki her sayfayı gerçek Chrome'da açar, baştan sona kaydırır ve
// lint/typecheck/build'in göremediği hata sınıflarını yakalar.
//
//   node tools/agents/smoke.mjs                 → worktree'nin üretim build'ini `next start` ile açar (3200+)
//   node tools/agents/smoke.mjs --url <adres>   → var olan bir sunucuya karşı (ör. http://localhost:3061)
//        --concurrency <n>   aynı anda açık sayfa sayısı (varsayılan 3)
//
// Neden: bir hareket düzeltmesi reduced-motion modunda `Promise.all([])` sonsuz döngüsüyle sekmeyi
// donduruyordu; yalnız normal modda bakılmıştı ve hatayı ancak iki tam inceleme turu yakaladı.
//
// Her sayfa iki bağlamda açılır:
//   masaüstü   1440×900, normal hareket
//   mobil-rm   390×844 dokunmatik, prefers-reduced-motion: reduce
// Kontroller: HTTP 200 · sayfa hatası (pageerror) yok · konsolda error yok · aynı kökten 4xx/5xx yok ·
// kaydırırken sayfa yanıt veriyor (evaluate ≤ 2 sn, sayfa içi zamanlayıcı ve rAF sayacı ilerliyor) ·
// mobilde yatay taşma yok · reduced-motion'da çalışan animasyon yok, [data-reveal] ve başlıklar görünür.
// Sayfa listesi elle yazılmaz: sunucunun /sitemap.xml'inden okunur (yeni ürün sayfası kendiliğinden girer).
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { git } from "./lib.mjs";

const argv = process.argv.slice(2);
const opt = (name) => {
  const i = argv.findIndex((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (i < 0) return null;
  return argv[i].includes("=") ? argv[i].split("=").slice(1).join("=") : argv[i + 1];
};
const cwd = git(["rev-parse", "--show-toplevel"]);
const log = (s) => process.stdout.write(`${s}\n`);
const die = (msg) => {
  process.stdout.write(`✗ smoke: ${msg}\n`);
  cleanup();
  process.exit(1);
};

// --- ayarlar (gerekçeli) ---
const CONCURRENCY = Math.max(1, Number(opt("concurrency") ?? 3));
const RESPONSIVE_MS = 2000; // sayfa içi evaluate bu sürede dönmezse sayfa donmuş sayılır
const LOAD_TIMEOUT_MS = 30000;
const STEP = 0.8; // kaydırma adımı, ekran yüksekliğinin oranı
const WAIT = { normal: 250, reduced: 1000 }; // reduced-motion'da her adımda ~1 sn bekle, sonra animasyonlara bak
const MAX_STEPS = 250;
// Reduced-motion'da "çalışıyor" görünse de tolere edilen animasyon: toplam süresi bu kadar kısa olan,
// tam ölçüm anında başlamış bir geçiş (globals.css süreleri 0,01 ms'ye indiriyor; sonsuz ya da uzun
// animasyon bu eşiğe hiç girmez).
const SHORT_ANIM_MS = 250;
// Bilinen konsol gürültüsü: yalnız gerekçesiyle ve dar desenle eklenir. Şu an boş.
const CONSOLE_ALLOW = [
  // { re: /desen/, why: "neden zararsız" },
];

const CONTEXTS = [
  { id: "masaüstü", wait: WAIT.normal, reduced: false, mobile: false, options: { viewport: { width: 1440, height: 900 }, reducedMotion: "no-preference" } },
  {
    id: "mobil-rm",
    wait: WAIT.reduced,
    reduced: true,
    mobile: true,
    options: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: "reduce" },
  },
];

// --- sunucu ---
let server = null;
let browser = null;
function cleanup() {
  if (server && server.exitCode === null) {
    try {
      if (process.platform === "win32") execFileSync("taskkill", ["/PID", String(server.pid), "/T", "/F"], { stdio: "ignore" });
      else server.kill("SIGTERM");
    } catch {
      // zaten çıkmış
    }
  }
  server = null;
}
process.on("exit", cleanup);
process.on("SIGINT", () => {
  cleanup();
  process.exit(130);
});

const portFree = (port) =>
  new Promise((resolve) => {
    const s = net.createServer();
    s.once("error", () => resolve(false));
    s.listen(port, () => s.close(() => resolve(true)));
  });

async function startServer() {
  if (!fs.existsSync(path.join(cwd, ".next", "BUILD_ID"))) die("üretim build'i yok (.next/BUILD_ID). Önce: pnpm build  (ya da --url ile çalışan bir sunucu verin)");
  let port = 3200;
  while (!(await portFree(port))) if (++port > 3299) die("3200-3299 arasında boş port yok.");
  const nextBin = path.join(cwd, "node_modules", "next", "dist", "bin", "next");
  // Doğrudan node: kabuk sarmalayıcısı yok, kapatırken öldürülen pid bizim çocuğumuz.
  server = spawn(process.execPath, [nextBin, "start", "-p", String(port)], { cwd, env: { ...process.env, NODE_ENV: "production" }, stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  server.stdout.on("data", (d) => (out += d));
  server.stderr.on("data", (d) => (out += d));
  const base = `http://localhost:${port}`;
  const t0 = Date.now();
  for (;;) {
    if (server.exitCode !== null) die(`next start çıktı (kod ${server.exitCode}):\n${out.trim().split(/\r?\n/).slice(-10).join("\n")}`);
    try {
      const r = await fetch(`${base}/sitemap.xml`);
      if (r.ok) return base;
    } catch {
      // henüz dinlemiyor
    }
    if (Date.now() - t0 > 60000) die("next start 60 sn içinde yanıt vermedi.");
    await new Promise((r) => setTimeout(r, 300));
  }
}

// --- yardımcılar ---
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
class Timeout extends Error {}
const within = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Timeout()), ms))]);
const short = (s, n = 160) => {
  const t = String(s).replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
};

// Sayfaya yüklemeden önce: zamanlayıcı ve rAF sayacı. İkisi de ilerlemiyorsa ana iş parçacığı kilitli.
const INIT = () => {
  const s = (window.__smoke = { tick: 0, raf: 0 });
  setInterval(() => s.tick++, 50);
  const f = () => {
    s.raf++;
    requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
};

// Sayfa içinde çalışır: konum, sayaçlar ve (istenirse) reduced-motion/taşma denetimleri.
const PROBE = ({ y, reduced, mobile, all, shortMs }) => {
  if (y !== null) window.scrollTo({ top: y, left: 0, behavior: "instant" });
  const de = document.documentElement;
  const vh = window.innerHeight;
  const res = { tick: window.__smoke?.tick ?? -1, raf: window.__smoke?.raf ?? -1, height: de.scrollHeight, scrollY: window.scrollY, vh, problems: [] };
  const desc = (el) => {
    const id = el.id ? `#${el.id}` : "";
    const cls = typeof el.className === "string" && el.className.trim() ? `.${el.className.trim().split(/\s+/).slice(0, 2).join(".")}` : "";
    const sec = el.closest("section[id]")?.id;
    return `${el.tagName.toLowerCase()}${id}${cls}${sec && sec !== el.id ? ` (#${sec})` : ""}`;
  };
  if (mobile && de.scrollWidth > de.clientWidth + 1) {
    const cw = de.clientWidth;
    const clipped = (el) => {
      for (let a = el.parentElement; a && a !== de; a = a.parentElement) if (getComputedStyle(a).overflowX !== "visible") return true;
      return false;
    };
    const culprits = [...document.body.querySelectorAll("*")]
      .filter((el) => el.getBoundingClientRect().right > cw + 1 && !(el.parentElement && el.parentElement.getBoundingClientRect().right > cw + 1) && getComputedStyle(el).position !== "fixed" && !clipped(el))
      .slice(0, 3)
      .map(desc);
    res.problems.push({ check: "yatay taşma", detail: `scrollWidth ${de.scrollWidth} > ${cw}${culprits.length ? `: ${culprits.join(", ")}` : ""}` });
  }
  if (reduced) {
    const running = document
      .getAnimations()
      .filter((a) => a.playState === "running")
      .filter((a) => {
        const t = a.effect?.getComputedTiming?.();
        return !(t && Number.isFinite(t.endTime) && t.endTime <= shortMs);
      });
    if (running.length) {
      const names = running.slice(0, 3).map((a) => `${a.animationName || a.transitionProperty || a.id || "animasyon"} @ ${a.effect?.target ? desc(a.effect.target) : "?"}`);
      res.problems.push({ check: "çalışan animasyon", detail: `${running.length} adet: ${names.join("; ")}` });
    }
    const hidden = [];
    for (const el of document.querySelectorAll("[data-reveal], main h1, main h2, [data-split]")) {
      if (!el.getClientRects().length) continue; // bu düzende gösterilmiyor (display:none)
      const r = el.getBoundingClientRect();
      if (!all && (r.bottom < 0 || r.top > vh)) continue;
      let op = 1;
      for (let a = el; a; a = a.parentElement) op *= Number(getComputedStyle(a).opacity);
      const vis = getComputedStyle(el).visibility;
      if (op < 0.99 || vis !== "visible") hidden.push(`${desc(el)} opacity ${op.toFixed(2)} ${vis}`);
    }
    if (hidden.length) res.problems.push({ check: "gizli içerik", detail: `${hidden.length} öğe: ${hidden.slice(0, 2).join("; ")}` });
  }
  return res;
};

const SECTIONS = () =>
  [...document.querySelectorAll("section[id]")].map((s) => {
    const r = s.getBoundingClientRect();
    return { id: s.id, top: r.top + window.scrollY, bottom: r.bottom + window.scrollY };
  });

// --- tek ziyaret: bir sayfa, bir bağlam ---
async function visit(url, pagePath, ctx) {
  const fails = [];
  const fail = (check, detail) => fails.push({ page: pagePath, ctx: ctx.id, check, detail });
  let passed = 0;
  const context = await browser.newContext(ctx.options);
  await context.addInitScript(INIT);
  const page = await context.newPage();
  const errors = [];
  const consoleErrors = [];
  const badResponses = [];
  const origin = new URL(url).origin;
  page.on("pageerror", (e) => errors.push(short(e.message)));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const text = m.text();
    if (CONSOLE_ALLOW.some((a) => a.re.test(text))) return;
    consoleErrors.push(short(text));
  });
  page.on("response", (r) => {
    if (r.status() >= 400 && r.url().startsWith(origin)) badResponses.push(`${r.status()} ${short(r.url().slice(origin.length), 100)}`);
  });

  let frozen = false;
  let steps = 0;
  try {
    let resp;
    try {
      resp = await page.goto(url, { waitUntil: "load", timeout: LOAD_TIMEOUT_MS });
    } catch (e) {
      frozen = true;
      fail("yükleme", e instanceof Error && /Timeout/i.test(e.message) ? `load olayı ${LOAD_TIMEOUT_MS / 1000} sn içinde gelmedi (donma?)` : short(e?.message ?? e));
    }
    if (resp) {
      if (resp.status() === 200) passed++;
      else fail("HTTP", `durum ${resp.status()}`);
    }
    if (!frozen) {
      await sleep(400);
      const sections = await within(page.evaluate(SECTIONS), RESPONSIVE_MS).catch(() => []);
      const where = (y, vh) => sections.find((s) => y + vh / 2 >= s.top && y + vh / 2 < s.bottom)?.id ?? "?";
      const seen = new Set();
      let y = 0;
      let prev = null;
      let target = 0;
      for (;;) {
        steps++;
        const at = prev ? `adım ${steps}, y≈${Math.round(target)}, #${where(target, prev.vh)}` : "ilk boyama";
        let p;
        try {
          p = await within(page.evaluate(PROBE, { y: prev ? target : null, reduced: false, mobile: false, all: false, shortMs: SHORT_ANIM_MS }), RESPONSIVE_MS);
          await sleep(ctx.wait);
          // Sayaçlar ilerlemeli. Uzun bir görevden hemen sonra evaluate sıradaki zamanlayıcıdan önce
          // çalışabilir; bu yüzden ilerlemediyse RESPONSIVE_MS boyunca tekrar bakılır, ancak o da
          // geçerse donma sayılır.
          const counters = () => within(page.evaluate(() => ({ tick: window.__smoke?.tick ?? -1, raf: window.__smoke?.raf ?? -1 })), RESPONSIVE_MS);
          let c = await counters();
          for (const until = Date.now() + RESPONSIVE_MS; (c.tick <= p.tick || c.raf <= p.raf) && Date.now() < until; ) {
            await sleep(200);
            c = await counters();
          }
          if (c.tick <= p.tick || c.raf <= p.raf) {
            frozen = true;
            fail("yanıt", `${at}: sayfa içi sayaç ${RESPONSIVE_MS / 1000} sn ilerlemedi (zamanlayıcı ${p.tick}→${c.tick}, rAF ${p.raf}→${c.raf})`);
            break;
          }
          const q = await within(page.evaluate(PROBE, { y: null, reduced: ctx.reduced, mobile: ctx.mobile, all: false, shortMs: SHORT_ANIM_MS }), RESPONSIVE_MS);
          for (const pr of q.problems) {
            if (seen.has(pr.check)) continue; // aynı kontrol bir kez raporlanır (ilk görüldüğü yer)
            seen.add(pr.check);
            fail(pr.check, `${at}: ${pr.detail}`);
          }
          p = q;
        } catch (e) {
          if (!(e instanceof Timeout)) throw e;
          frozen = true;
          fail("donma", `${at}: sayfa ${RESPONSIVE_MS / 1000} sn içinde yanıt vermedi`);
          break;
        }
        prev = p;
        const maxY = Math.max(0, p.height - p.vh);
        if (y >= maxY || steps >= MAX_STEPS) break;
        y = Math.min(maxY, y + p.vh * STEP);
        target = y;
      }
      if (!frozen && ctx.reduced) {
        // son durumda sayfadaki bütün öğeler (yalnız ekrandakiler değil)
        const end = await within(page.evaluate(PROBE, { y: null, reduced: true, mobile: false, all: true, shortMs: SHORT_ANIM_MS }), RESPONSIVE_MS).catch(() => {
          frozen = true;
          fail("donma", `sayfa sonu: sayfa ${RESPONSIVE_MS / 1000} sn içinde yanıt vermedi`);
          return null;
        });
        for (const pr of end?.problems ?? []) {
          if (seen.has(pr.check)) continue;
          seen.add(pr.check);
          fail(pr.check, `sayfa sonu: ${pr.detail}`);
        }
      }
      if (!frozen) {
        passed++; // yanıt
        if (ctx.mobile && !seen.has("yatay taşma")) passed++;
        if (ctx.reduced && !seen.has("çalışan animasyon")) passed++;
        if (ctx.reduced && !seen.has("gizli içerik")) passed++;
      }
    }
    // Sayfa donmuşsa da olaylar buraya kadar toplanmıştır.
    if (errors.length) fail("pageerror", `${errors.length} adet: ${errors.slice(0, 2).join(" | ")}`);
    else passed++;
    if (consoleErrors.length) fail("konsol hatası", `${consoleErrors.length} adet: ${consoleErrors.slice(0, 2).join(" | ")}`);
    else passed++;
    if (badResponses.length) fail("4xx/5xx istek", `${badResponses.length} adet: ${[...new Set(badResponses)].slice(0, 3).join(", ")}`);
    else passed++;
  } finally {
    // Donmuş sekme kapanırken de takılabilir; bağlamı süreyle kapat, olmazsa tarayıcı sonunda kapanır.
    await within(context.close(), 5000).catch(() => {});
  }
  return { fails, passed, steps };
}

// --- ana akış ---
const t0 = Date.now();
let chromium;
try {
  ({ chromium } = await import("playwright-core"));
} catch {
  die("playwright-core kurulu değil (pnpm install).");
}

const base = (opt("url") ?? (await startServer())).replace(/\/+$/, "");

let sitemap;
try {
  const r = await fetch(`${base}/sitemap.xml`);
  if (!r.ok) die(`${base}/sitemap.xml → HTTP ${r.status}`);
  sitemap = await r.text();
} catch (e) {
  die(`${base}/sitemap.xml okunamadı: ${e.message}`);
}
// Sitemap'teki canlı adresleri yerel köke eşle (host değişir, yol aynı kalır).
const pages = [...new Set([...sitemap.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => {
  const u = new URL(m[1].replace(/&amp;/g, "&"));
  return u.pathname + u.search;
}))];
if (!pages.length) die("sitemap.xml'de hiç adres yok.");

try {
  browser = await chromium.launch({ channel: "chrome", headless: true });
} catch (e) {
  die(
    `sistem Chrome'u açılamadı (playwright-core tarayıcı indirmez; Google Chrome kurulu olmalı).\n  ${short(e.message, 300)}\n  Chrome olmayan ortamda: node tools/agents/verify.mjs --no-smoke (merge için sayılmaz)`,
  );
}

const jobs = pages.flatMap((p) => CONTEXTS.map((c) => ({ p, c })));
const results = [];
let next = 0;
await Promise.all(
  Array.from({ length: Math.min(CONCURRENCY, jobs.length) }, async () => {
    while (next < jobs.length) {
      const { p, c } = jobs[next++];
      try {
        results.push(await visit(`${base}${p}`, p, c));
      } catch (e) {
        results.push({ fails: [{ page: p, ctx: c.id, check: "betik", detail: short(e?.message ?? e, 200) }], passed: 0, steps: 0 });
      }
    }
  }),
);

await within(browser.close(), 10000).catch(() => {});
browser = null;
cleanup();

const fails = results.flatMap((r) => r.fails);
const passed = results.reduce((n, r) => n + r.passed, 0);
const steps = results.reduce((n, r) => n + r.steps, 0);
const secs = Math.round((Date.now() - t0) / 1000);
const summary = `${pages.length} sayfa × ${CONTEXTS.length} bağlam, ${steps} kaydırma adımı, ${secs} sn`;
if (!fails.length) {
  log(`✓ smoke: ${passed} kontrol geçti (${summary})`);
  process.exit(0);
}
const order = new Map(pages.map((p, i) => [p, i]));
fails.sort((a, b) => order.get(a.page) - order.get(b.page) || a.ctx.localeCompare(b.ctx));
log(`✗ smoke: ${fails.length} kontrol başarısız, ${passed} geçti (${summary})`);
const MAX = 28;
for (const f of fails.slice(0, MAX)) log(`  ${f.page} [${f.ctx}] ${f.check}: ${f.detail}`);
if (fails.length > MAX) log(`  … ve ${fails.length - MAX} başarısızlık daha`);
process.exit(1);
