# Luffy-TypeWriter: User Guide

This guide assumes you have **never used Obsidian**. Skip anything you already know.

1. [Install and launch](#1-install-and-launch)
2. [First run: the tutorial and your vault](#2-first-run)
3. [Using the widget](#3-using-the-widget)
4. [Voice input](#4-voice-input)
5. [Obsidian in 5 minutes](#5-obsidian-in-5-minutes)
6. [A full day, start to finish](#6-a-full-day-start-to-finish)
7. [Using your plans in Notion, Notepad, OneNote and others](#7-using-your-plans-in-other-apps)
8. [Troubleshooting](#8-troubleshooting)

---

## 1. Install and launch

**Easiest: download the installer** from the repository's **Releases** page.

| System | Download | Notes |
|---|---|---|
| Windows 10/11 | `Luffy-TypeWriter-Setup-x.y.z.exe` | Double-click. If SmartScreen warns, click **More info → Run anyway**. |
| Mac, Apple chip | `...-arm64.dmg` | Open it, drag the app into **Applications**, then **right-click → Open → Open** the first time. |
| Mac, Intel chip | `...-x64.dmg` | Same as above. (Apple menu → *About This Mac* tells you which chip you have.) |
| Linux | `...AppImage` | `chmod +x` it, then run it. |

The warnings appear because the app is not signed with a paid developer certificate. It is open source, so you can read the code.
If a Mac says the app is "damaged", run this once in Terminal, then open it again:
`xattr -cr /Applications/Luffy-TypeWriter.app`

**From source (developers):**
```bash
git clone https://github.com/TuskFrihida/Luffy-TypeWriter.git
cd Luffy-TypeWriter
npm install
npm start
```

To **close** the widget use the small ✕ at its top-right. – minimises it.

## 2. First run

1. **Tutorial.** A short five-step tour opens. Press **NEXT**, or **SKIP** (also `Esc`) if you'd rather explore. Replay it any time with the **?** button.
2. **Choose your vault.** The app asks *"Where's your Obsidian vault?"*
   - If you use Obsidian, the app lists the vaults it finds. Click yours.
   - Otherwise click **BROWSE** and pick any folder. A normal folder works fine; Obsidian can open it later (see section 5).
   - **Folder inside the vault** defaults to `Luffy-TypeWriter`. Everything the app writes goes only in there.
   - Optionally choose your **voice language** and accuracy.
3. Click **SAVE**. You only do this once. Change it later with ⚙ (when no plan is active).

## 3. Using the widget

**Create a plan**: in the big box, type, paste (`Ctrl+V`, or `⌘V` on Mac), speak with the mic, or drag a `.md` file onto the widget.
```markdown
# Today's Plan

## University
- [ ] Review lecture notes
- [ ] Finish network assignment

## Personal
- [ ] Exercise
```
- First `#` line = the plan title. `##` lines = sections. `- [ ]` lines = tasks.
- Press **LOAD PLAN**. If something is missing it says `Couldn't read this plan :(` and tells you what.

**Work through it**
- **Focus mode** (default) shows one task with a "NEXT UP" tag. Click it: it checks off with a burst and sound, then the next task slides in.
- **`≡`** shows the full list. Click any task to check or uncheck it. **`●`** goes back to focus mode.
- **`+`** adds a quick task (it goes under `## Quick Tasks`).
- **`♪` / `✕`** mutes or unmutes sounds.
- Drag the widget by any plain area (the red body, the title) to move it. It remembers where you left it.

**Finish**: when the last task is ticked you get a celebration, then a box: *What did you accomplish today?*
Write or speak a note and press **SAVE + NEW PLAN** (or **SKIP**). The plan stays in your vault either way.

**Stop early**: press **Ctrl+C** (not while typing in a box). **Log it** keeps the plan and records your progress; **Discard** deletes that one plan; **Cancel** does nothing.
(On a Mac this is the `control` key + C, not ⌘C, so normal copy is never affected.)

**Restarting is safe.** Close the app mid-plan and it reopens exactly where you were.

### Use your own mascot
1. Finish or put away the current plan, then click **⚙**.
2. Under **Mascot**, click **USE MY PICTURE** and choose a PNG or JPG. A PNG with a transparent background looks best. The header shows the top of the picture, so a figure with its head near the top works well.
3. Click **CANCEL** to close settings. The picture is already saved.

The app keeps its own copy in its settings folder, so you can move or delete the original. The picture is never uploaded or put in your vault. **BUILT-IN** brings the original character back. The app icon doesn't change.

## 4. Voice input

Look for the round **microphone** button: beside the plan box, beside the quick-task field, and in the finishing-note box.

1. Click the mic. Your system may ask for microphone permission (allow it).
2. Speak. A bar shows `Recording 0:07` and a level meter. Up to 2 minutes.
3. Click the mic again (or press `Esc` to cancel).
4. After a moment the text appears:
   - **Plan box**: your speech is *arranged* into a tidy plan (see "Smart arrangement" below). Edit freely, then **LOAD PLAN**.
   - **Quick task**: one line of text.
   - **Finishing note**: appended to your note.

Good to know:
- **First use downloads a speech model once** (about 45 MB for *Fast*, 80 MB for *Accurate*, which is the default, and 250 MB for *Best*). After that it works **offline**.
- Your voice is processed **on your computer**. Audio is not uploaded and not saved; only the text you see is kept.
- Pick your **language** in ⚙ (or leave *Auto-detect*). Use *Fast* on older computers.
- Tip: speak naturally, or in short, clear sentences: "Review the lecture notes. Finish the network assignment. Go for a run."

**Smart arrangement.** You don't have to dictate perfectly. For the plan box the app:
- removes filler and lead-ins ("um, so today I need to...", "n'oublie pas de...");
- splits run-on speech into separate tasks ("call mom then book the dentist, and buy milk");
- puts *urgent / first / ASAP* tasks on top and *last / at the end* tasks at the bottom;
- sorts tasks that have a time ("gym at 6 pm", "meeting at 9") by the clock;
- groups tasks under sections when it clearly helps (University, Work, Health, Home & Errands, Personal), or when you say *"section Work"* out loud;
- picks a title if you say one ("Tomorrow's plan", "Plan for Friday"), and ignores duplicates;
- merges into what is already in the box instead of replacing it.

Example: *"Um, so tomorrow I need to finish the report, call the dentist at 4 pm, and urgent: send the invoice. Also buy groceries at the end."* becomes:
```markdown
# Tomorrow's Plan

## Work
- [ ] Send the invoice
- [ ] Finish the report

## Health
- [ ] Call the dentist at 4 pm

## Home & Errands
- [ ] Buy groceries
```
It is a set of rules (no AI model, no internet), so it is predictable. If a guess is wrong, just edit the text before pressing **LOAD PLAN**.

## 5. Obsidian in 5 minutes

**What it is.** Obsidian is a note-taking app whose notes are ordinary text (`.md`) files in an ordinary folder called a **vault**. There is no account and nothing is uploaded. Luffy-TypeWriter simply writes files into that folder, so **Obsidian doesn't even need to be open** while you work.

**Get it.** Install from [obsidian.md](https://obsidian.md) → *Create new vault* → name it (for example `Productivity`) and choose where it lives. That folder is your vault. Use it in step 2 above.

**See your plans.** Open Obsidian. In the **left sidebar (file explorer)** you'll find your folder:
```
Productivity/                  <- your vault
└── Luffy-TypeWriter/
    ├── Plans/
    │   ├── today's-plan.md              <- the plan, readable and editable
    │   └── today's-plan.progress.json   <- progress (Obsidian hides this file; leave it alone)
    └── Activity Log.md                  <- a diary with links to each plan
```
Click a note to open it. New plans appear within a second or two, with no refresh needed.

**Handy basics**

| I want to... | Do this |
|---|---|
| Switch between reading and editing | `Ctrl+E` (`⌘E` on Mac) |
| Jump to any note by name | `Ctrl+O` |
| Search all notes | `Ctrl+Shift+F` |
| Follow a `[[link]]` | Click it (`Ctrl+click` opens a new tab) |
| Make my own note | `Ctrl+N` |

**Three rules so nothing gets confused**
1. You **can** edit plan notes in Obsidian (fix typos, add comments, write around the tasks).
2. **Tick tasks in the widget, not in Obsidian**, while a plan is active. The widget's progress file is the source of truth and would undo a tick made elsewhere.
3. Don't rename or delete the `.progress.json` files. If you add or remove tasks by hand, the widget notices the count changed and rebuilds progress from the checkboxes (it tells you).

Since it's plain text, you can back up or sync the vault however you like (copy the folder, a cloud-synced folder, Obsidian Sync...).

## 6. A full day, start to finish

*Sara is a student. Her vault is called `Productivity`. Times are illustrative.*

**08:55, plan.** Sara opens Luffy-TypeWriter, clicks the mic and says: *"Review the lecture notes. Finish the network assignment. Go for a run. Read for thirty minutes."* The plan box now holds:
```markdown
# Today's Plan

- [ ] Review the lecture notes
- [ ] Finish the network assignment
- [ ] Go for a run
- [ ] Read for thirty minutes
```
She edits one word, presses **LOAD PLAN**. The paper prints with a typewriter sound. In Obsidian, `Luffy-TypeWriter/Plans/today's-plan.md` has appeared, and the Activity Log says:
```markdown
## 2026-12-18

- 08:55 — 📝 Plan created: [[Luffy-TypeWriter/Plans/today's-plan|Today's Plan]] (4 tasks)
```

**09:42, first task.** She clicks *Review the lecture notes*. A burst, a whoosh, the mascot cheers. In the file the line became:
```markdown
- [x] Review the lecture notes (done 2026-12-18 09:42)
```
and `today's-plan.progress.json` records `{"done": true, "at": "2026-12-18T09:42:07.000Z"}` for that task.

**11:00, something comes up.** She presses **+** and says *"Email the professor."* It's added under `## Quick Tasks` at the bottom of the plan. Obsidian shows it too.

**13:00, lunch.** She closes the widget. When she reopens it, the plan is exactly where she left it (2 of 5 done).

**17:15, all done.** The last tick triggers the **ALL DONE!** celebration. Then the popup asks what she accomplished. She taps the mic: *"Networks were hard but I understood subnetting. Proud I went for a run."* and clicks **SAVE + NEW PLAN**. The plan file gains:
```markdown
---

**Session note (2026-12-18 17:20):** Networks were hard but I understood subnetting. Proud I went for a run.
```
and the Activity Log now reads:
```markdown
- 08:55 — 📝 Plan created: [[Luffy-TypeWriter/Plans/today's-plan|Today's Plan]] (4 tasks)
- 17:15 — ✅ Plan completed: [[Luffy-TypeWriter/Plans/today's-plan|Today's Plan]] (5/5)
- 17:20 — 🗒️ Session note saved: [[Luffy-TypeWriter/Plans/today's-plan|Today's Plan]] — Networks were hard but I understood subnetting...
```

**Evening, in Obsidian.** Sara opens `Activity Log`, clicks the link, and reads the whole day with timestamps. Tomorrow she starts a fresh plan; today's stays in her vault forever.

*What if she had stopped at 15:00?* **Ctrl+C → Log it** would have added `⏸️ Plan put away: [[...]] — 3/5 done` to the log and kept the plan. **Discard** deletes just that plan.

## 7. Using your plans in other apps

Your plans are ordinary Markdown files, so any app that reads text can use them. The widget only needs *a folder*. Pick one in setup.

| App | How |
|---|---|
| **Notion** | In Notion choose **Import → Text & Markdown** and select a plan from `.../Luffy-TypeWriter/Plans/`. Task lines become to-do checkboxes. (This is a one-time copy; Notion won't live-sync with the folder.) |
| **Windows Notepad** | Right-click a plan → **Open with → Notepad**. Everything is readable. Remember rule 2 in section 5: tick tasks in the widget. |
| **OneNote** | OneNote can't import `.md` directly. Open the plan in Notepad, copy, and paste into a page. |
| **Apple Notes / TextEdit (Mac)** | Open the `.md` in TextEdit, or copy and paste into Notes. |
| **VS Code, Typora, Logseq, etc.** | Open the folder; they all read `.md` natively. |
| **Cloud sync (OneDrive, iCloud Drive, Dropbox...)** | Choose a vault folder *inside* the synced folder; your plans sync on their own. |

To **bring a plan from another app in**, export or copy it as Markdown, then paste it into the widget or drag the `.md` file onto it. Your original file is never modified.

## 8. Troubleshooting

| Problem | What to do |
|---|---|
| Red banner **"Not saved to Obsidian"** | The vault can't be reached (drive unplugged, folder moved). Your tick is kept in memory. Fix the cause, then click **RETRY**. |
| "Couldn't read this plan :(" | The plan needs a `# Title` line and at least one `- [ ] task` line. |
| Mic does nothing / "No microphone found" | Plug one in or pick it in system sound settings. On Windows: *Settings → Privacy → Microphone*. On Mac: *System Settings → Privacy & Security → Microphone*, enable Luffy-TypeWriter. |
| "Couldn't download the speech model" | You need internet **once** for the first voice use. Try again when online, or pick *Fast* (smaller) in ⚙. |
| Voice is slow or inaccurate | Pick the right language in ⚙ rather than Auto-detect; choose *Fast* on older computers; speak in short sentences. |
| The widget opened on the idle screen and said its plan "is no longer in the vault" | The plan file was moved or deleted. Nothing else is affected. |
| I want to change the vault | Click ⚙ (finish or put away the active plan first). |
| Where are the app's own settings? | `%APPDATA%\Luffy-TypeWriter\config.json` (Windows) or `~/Library/Application Support/Luffy-TypeWriter/config.json` (Mac). It holds only settings, never your plans. |
