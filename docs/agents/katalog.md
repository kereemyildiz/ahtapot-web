# Katalog (doğrulama: 2026-11-08; ★ ve tarih `gh api`)

| Araç | Ne | Bizim için en iyi fikir | Zayıf yan | Kaynak | Tarih / sayı |
|---|---|---|---|---|---|
| Claude Code | Subagent, agent view (önizleme), agent teams (deneysel), dynamic workflows, hooks, skills, plugins | Workflow: plan script'te, ara sonuç bağlam dışı; `omitClaudeMd`; `plugin eval` | Teams'te worktree yok; çoklu ajan token'ı katlar | [agents](https://code.claude.com/docs/en/agents) | v2.1.319, 2026-11-06, 154.959★ |
| superpowers | Skill metodolojisi | Skill için TDD; bağımsız inceleme | "Sormadan yürüt" akışı onay modelimize aykırı | [repo](https://github.com/obra/superpowers) | v7.0.2, 2026-11-03, 314.414★ |
| Gas Town | Mayor, Polecat, Refinery, Witness, Deacon, Seance | Bors tarzı merge kuyruğu; önceki oturumu sorgulama (Seance); ciddiyete göre yükseltme | Tmux; Windows'ta tam akış için WSL | [repo](https://github.com/gastownhall/gastown) | v1.2.1, 2026-06-06; push 2026-10-28; 18.734★ |
| Beads | Git tabanlı görev defteri | Kalıcı bağımlı görev | İkinci durum deposu | [repo](https://github.com/gastownhall/beads) | v1.3.4, 2026-11-04, 28.590★ |
| firstmate | "Agent distro": AGENTS.md + skill + script; tek muhatap, scout/ship | Sıfır token watcher; `learnings.md`; boş kuyrukta iyileştirme yapmama | macOS/Linux rozeti, tmux varsayılan | [repo](https://github.com/kunchenguid/firstmate) | push 2026-11-08, 8.679★; sürüm doğrulanmadı |
| claude-squad | Terminal ajan yöneticisi | Oturum listesi | Tmux bağımlı (repo notu, `tools/agents/README.md`) | [repo](https://github.com/smtg-ai/claude-squad) | v1.0.20, 2026-08-20, 8.749★ |
| Conductor | Mac uygulaması, worktree'li paralel ajan | Diff/önizleme arayüzü | Windows doğrulanmadı; Meta'ya katılım iddiası tek kaynak | [wotai](https://wotai.co/blog/conductor-joins-meta) | Doğrulanmadı |
| Crystal → Nimbalyst | Worktree masaüstü | Paralel oturum görünümü | Ad değişti, Crystal durağan | [repo](https://github.com/stravu/crystal) | v0.3.5, 2026-02-26, 3.129★ |
| ccmanager | Oturum yöneticisi | Çoklu CLI desteği | Küçük | [repo](https://github.com/kbwo/ccmanager) | v4.4.11, 2026-10-27, 1.278★ |
| vibe-kanban | Kanban + ajanlar | Görev panosu | Sürüm durağan görünüyor | [repo](https://github.com/BloopAI/vibe-kanban) | Sürüm 2026-04-24; push 2026-11-04; 28.617★ |
| OpenAI Codex | CLI + bulut | Harness engineering: kısa harita, temizlik ajanları | Bulut subagent ayrıntısı doğrulanmadı | [repo](https://github.com/openai/codex) | rust-v0.167.0, 2026-11-06, 133.727★ |
| Cursor | IDE + cloud agents, Automations | VM içi ajan, yerelden buluta geçiş | Kapalı; ikincil kaynaklar çelişiyor | [özet](https://www.morphllm.com/cursor-background-agents) | Doğrulanmadı |
| Devin | Bulut ajan; managed devins, planlı oturumlar | Oturumdan bilgi önerisi + insan onayı; Knowledge → Skills göçü | Kapalı, maliyet | [notlar](https://docs.devin.ai/release-notes/overview.md) | İkincil tarayıcıda 2026.10.19 |
| OpenHands | Açık kaynak ajan platformu | Konteyner izolasyonu (görüş, açılmadı) | Yükü bize fazla (görüş) | [repo](https://github.com/OpenHands/OpenHands) | v1.37.0, 2026-11-06, 92.947★ |
| Aider | Terminal eşli programlama | Repo map, otomatik commit (görüş, açılmadı) | Yavaşlamış | [repo](https://github.com/Aider-AI/aider) | v0.86.0, 2025-08-09; push 2026-05-22; 50.022★ |
| Amp | Ticari ajan; Oracle, Librarian | Farklı modelden ikinci görüş | Handoff/compaction anlatımı kaynaklarda çelişiyor | [özet](https://rywalker.com/research/amp-sourcegraph) | Doğrulanmadı |
| Factory | Droid, Signals | Sürtünme → bilet → PR → insan onayı | Kapalı, rakamlar beyan | [blog](https://factory.com/news/factory-signals) | Yazı 2026-01-23 |
| GitHub Copilot / Agent HQ | Mission control, çoklu ajan | Tek kontrol ekranı | PR/bulut odaklı; erişim anlatımı çelişiyor | [blog](https://github.blog/news-insights/company-news/welcome-home-agents/) | Önizleme 2026-02-04 |
| Jules | Async ajan | Scheduled tasks | **Kapanıyor:** 11-11'de salt okunur, 2026-12-31 son | [TechRadar](https://techradar.com/pro/google-kills-off-jules-its-ai-coding-agent-which-promised-to-do-all-the-jobs-you-didnt-want-to) | 2026-10-29 duyuru |
| Kiro | Spec odaklı IDE | Spec + olay hook'ları | Hook biçimi geçişte | [repo](https://github.com/kirodotdev/Kiro) | push 2026-11-05, 4.452★ |
| Spec Kit | SDD araç seti | Şartname akışı | Süreç yükü (görüş) | [repo](https://github.com/github/spec-kit) | v1.3.2, 2026-11-06, 148.602★ |
| BMAD | Rol tabanlı metodoloji | Rol şablonları | Ağır süreç (görüş) | [repo](https://github.com/bmad-code-org/BMAD-METHOD) | v6.12.4, 2026-10-14, 55.123★ |
| Goose | Açık kaynak ajan | Reçete/uzantı (görüş, açılmadı) | Doğrulanmadı | [repo](https://github.com/aaif-goose/goose) | v1.57.0, 2026-10-28, 56.354★ |
| Cline | IDE/CLI ajan | Plan/Act (görüş, açılmadı) | Doğrulanmadı | [repo](https://github.com/cline/cline) | v4.1.26, 2026-10-26, 71.458★ |
| Roo Code | IDE ajan | Modlar | **Arşivlenmiş** | [repo](https://github.com/RooCodeInc/Roo-Code) | push 2026-05-15, 24.237★ |
| OpenCode | Açık kaynak ajan | Sağlayıcıdan bağımsız | Doğrulanmadı | [repo](https://github.com/anomalyco/opencode) | v1.19.5, 2026-10-28, 225.431★ |
| Gemini CLI / Antigravity | Google ajanları | Jules'un devri Antigravity'ye | Doğrulanmadı | [repo](https://github.com/google-gemini/gemini-cli) | push 2026-11-08, 108.779★ |
| ruflo (eski claude-flow) | Sürü orkestrasyonu | Yok | İddialar doğrulanmadı | [repo](https://github.com/ruvnet/ruflo) | v3.72.2, 2026-11-06, 81.223★ |
| HumanLayer | Ajan akışı ve insan onayı | Araştır-planla-uygula disiplini (görüş) | Sürüm eski | [repo](https://github.com/humanlayer/humanlayer) | pro-0.20.0, 2025-12-23; push 2026-11-05; 12.838★ |
| container-use | Ajan için konteyner | Yalıtım | Bizim kararımızla alınmadı | [repo](https://github.com/dagger/container-use) | push 2026-09-21, 4.087★ |
| Sculptor | Paralel ajan | Yok | Küçük | [repo](https://github.com/imbue-ai/sculptor) | push 2026-11-08, 246★ |
| mini-swe-agent | 100 satır ajan | Sadelik referansı | Orkestrasyon yok | [repo](https://github.com/SWE-agent/mini-swe-agent) | push 2026-11-02, 9.377★ |
| autoresearch | Karpathy'nin deney döngüsü | Doğrulanabilir metrikle döngü | Eğitim odaklı | [repo](https://github.com/karpathy/autoresearch) | push 2026-03-26, 99.556★ |

## Desenler

| Desen | Nerede |
|---|---|
| Tek muhatap orkestratör | firstmate, Gas Town Mayor |
| Worktree izolasyonu | Çoğu |
| Scout/ship ayrımı | firstmate |
| Durum diskte | firstmate, Beads, Gas Town |
| Merge kuyruğu | Gas Town Refinery |
| Bağımsız değerlendirici | Anthropic, superpowers, Amp Oracle |
| Sıfır token izleyici | firstmate |
| Sürtünmeden iyileştirme | Factory Signals |
| Oturumdan bilgi önerisi + onay | Devin |
| Harness silme/temizlik | Anthropic, OpenAI |
| Eval | Anthropic, `plugin eval`, Meta-Harness |
| Plan script'te | CC workflows, Gas Town Molecules |
| Önceki oturumu sorgulama | Gas Town Seance |
| Mail/kanal | Gas Town, teams |
