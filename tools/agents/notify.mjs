// Notification hook'u: Claude Code'un bildirimini Windows bildirimi olarak gösterir.
// Paket kurmaz; Windows PowerShell 5.1'in yerleşik WinRT erişimini kullanır (pwsh 7'de bu erişim yok).
// Metin betiğe gömülmez, ortam değişkeniyle geçer ve XML için kaçırılır (bildirim metni komut olamaz).
//
// Hook hemen döner, bildirimi kendisinin bağımsız bir kopyası gösterir. Neden iki aşama (ölçüldü):
// - PowerShell'i `detached` başlatmak olmuyor: konsolsuz süreçte betik çalışmadan exit 0 ile çıkıyor.
// - Ekli başlatıp çıkmak olmuyor: libuv Windows'ta çocukları ebeveynle birlikte öldüren bir job'a koyar.
// - PowerShell açılışı 1-3 sn; hook'u o kadar bekletmek istemiyoruz. Node ise konsolsuz sorunsuz çalışır.
// Başarısızlık sessizdir, işi hiçbir zaman bloklamaz.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const SCRIPT = `
$ErrorActionPreference = 'Stop'
[void][Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
[void][Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime]
$title = [Security.SecurityElement]::Escape($env:AHTAPOT_NOTIFY_TITLE)
$body = [Security.SecurityElement]::Escape($env:AHTAPOT_NOTIFY_BODY)
$xml = New-Object Windows.Data.Xml.Dom.XmlDocument
$xml.LoadXml("<toast><visual><binding template='ToastGeneric'><text>$title</text><text>$body</text></binding></visual></toast>")
$app = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe'
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($app).Show([Windows.UI.Notifications.ToastNotification]::new($xml))
`;

/** Bağımsız kopya: PowerShell'i başlatır, bitmesini bekler (en çok 15 sn). */
function showToast() {
  setTimeout(() => process.exit(0), 15000).unref();
  const child = spawn(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(SCRIPT, "utf16le").toString("base64")],
    { stdio: "ignore", windowsHide: true },
  );
  child.on("error", () => {});
}

/** Hook: girdiyi okur, bağımsız kopyayı başlatır ve döner. */
async function startDetached() {
  setTimeout(() => process.exit(0), 2000).unref();
  let raw = "";
  for await (const chunk of process.stdin) raw += chunk;
  const input = JSON.parse(raw);
  if (typeof input.message !== "string" || !input.message.trim()) return;

  const child = spawn(process.execPath, [fileURLToPath(import.meta.url), "--show"], {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
    env: {
      ...process.env,
      AHTAPOT_NOTIFY_TITLE: (typeof input.title === "string" && input.title.trim() ? input.title : "Claude Code").slice(0, 120),
      AHTAPOT_NOTIFY_BODY: input.message.slice(0, 300),
    },
  });
  child.on("error", () => {});
  child.unref();
}

async function main() {
  if (process.platform !== "win32") return;
  if (process.argv[2] === "--show") showToast();
  else await startDetached();
}

main().catch(() => {
  process.exitCode = 0; // fail-open
});
