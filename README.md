# 🎬 Video Editor Portfolio

A cinematic, animated portfolio for video editors and motion designers, with a built-in **video template showcase**. It's built for **GitHub Pages**, so hosting is free, with no build step and no server.

![Preview](assets/img/og-cover.svg)

## ✨ Features

| | |
|---|---|
| 🎞️ **Timecode preloader** | Counts up like a render in 24 fps timecode |
| 🌌 **WebGL hero** | Three.js shader with light leaks, an anamorphic flare and chromatic aberration that react to the mouse (rendered at half resolution so it stays light) |
| 🔁 **Rotating hero word** | "I cut *stories / brands / moments* that move", with letters rolling in and out |
| 🎚️ **Animated NLE timeline** | V1–V3 clip tracks, an audio waveform and a moving playhead |
| 🎬 **Cinematic featured slider** | Full-screen clip-path wipes with a light-bar sweep, letter-by-letter title reveals, a rolling counter, autoplay progress bars, swipe/drag and arrow keys |
| 🎨 **Before/after grading** | Drag to compare log footage with the final grade, and switch between 5 looks (Teal & Orange, Bleach Bypass, Warm Film, Noir, Cyberpunk) |
| ⌘ **Command palette** | Press <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>K</kbd> or <kbd>/</kbd> to fuzzy-search sections, projects and templates |
| 🔤 **Kinetic typography** | 3D letter-by-letter title reveals, decoder-style text scramble, and an About statement revealed word by word as you scroll |
| 🃏 **Stacking service cards** | Cards pin and stack as you scroll, with a cursor-following spotlight |
| 📊 **Audio-meter skill bars** | Segmented green → amber → red meters |
| ⚡ **Scroll velocity** | The marquee speeds up and reverses with your scroll, and galleries skew with momentum |
| ✨ **View Transitions API** | Template cards morph into place when you filter or search |
| 🔗 **Deep links + share** | Every project and template has its own URL (`#template/glitch-title-pack`) and a Share button |
| 🧈 **Smooth scroll** | Lenis plus GSAP ScrollTrigger |
| ↔️ **Horizontal work gallery** | Pinned scroll on desktop, stacked on mobile, hover to play |
| 🧩 **Template store** | Category filters, live search, hover previews with a progress bar, a detail modal and buy/download buttons |
| 🖱️ **Custom cursor** | Magnetic buttons, plus "PLAY" / "PREVIEW" / "DRAG" labels |
| ⏱️ **Timeline scrubber** | Scroll progress bar with a playhead |
| 🐍 **Python media pipeline** | Auto thumbnails, compressed previews, metadata, validation, sitemap and demo-media generation |
| 🚀 **GitHub Actions** | Auto-deploys to Pages on every push |
| ♿ **Accessible** | Keyboard navigation, ARIA roles, `prefers-reduced-motion` support and focus-trapped dialogs |

**Tech:** HTML5 · CSS3 (custom properties, clip-path, backdrop-filter) · JavaScript (ES2022) · [GSAP 3](https://gsap.com) · [Lenis](https://lenis.darkroom.engineering) · [Three.js](https://threejs.org) / GLSL · Python 3 · FFmpeg · GitHub Actions

## 📁 Project structure

```
├── index.html                 # Page layout
├── 404.html                   # Custom "media offline" page
├── assets/
│   ├── css/style.css          # All styling
│   ├── js/main.js             # Core: scroll, gallery, templates, modal, deep links
│   ├── js/fx.js               # Slider, grading, command palette, text effects
│   └── img/                   # Favicon + social share image
├── data/
│   ├── site.json              # ← YOUR name, email, socials, showreel
│   ├── projects.json          # ← your work
│   └── templates.json         # ← your video templates
├── media/                     # Your thumbnails & preview clips (made by the script)
│   └── demo/                  # Original placeholder clips (replace with your work)
├── scripts/build_showcase.py  # Python media pipeline
└── .github/workflows/deploy.yml
```

## 1️⃣ Make it yours

Open **`data/site.json`** and fill in your details:

```json
{
  "name": "Your Name",
  "brand": "YOURNAME",
  "email": "you@example.com",
  "formspreeId": "",
  "showreel": { "video": "media/showreel.mp4", "poster": "media/showreel.jpg" },
  "socials": [{ "label": "YouTube", "url": "https://youtube.com/@you" }]
}
```

Other optional fields:

| Field | What it does |
|---|---|
| `location` | Shown under your portrait |
| `portrait` | Path to your photo (e.g. `media/me.jpg`). If empty, your initials are shown |
| `bio` | Replaces the About statement |
| `grading.image` | Frame used by the before/after slider with simulated looks |
| `grading.before` + `grading.after` | Use two **real** frames from your own grade instead (the look buttons hide automatically) |

In `data/projects.json`, set `"featured": true` on the projects you want in the full-screen slider (2–5 works best).

- **Contact form:** create a free form at [formspree.io](https://formspree.io) and paste its ID into `formspreeId`. Until you do, the form opens the visitor's email app addressed to your `email`.
- Also replace `Your Name` in the `<title>` and `og:title` tags at the top of `index.html`, which search engines and link previews read.
- Edit the services, stats and testimonials directly in `index.html`.

## 2️⃣ Add your videos and templates

Install [FFmpeg](https://ffmpeg.org/download.html) (on Windows: `winget install ffmpeg`), then run:

```bash
# Add a template (makes a thumbnail + an 8-second 720p hover preview)
python scripts/build_showcase.py add template "D:/Renders/glitch-titles.mp4" \
  --title "Glitch Title Pack" --category Titles \
  --software "After Effects,Premiere Pro" --price "$19" --featured \
  --download "https://yourname.gumroad.com/l/glitch" \
  --description "24 RGB-split glitch titles."

# Add a portfolio project
python scripts/build_showcase.py add project "D:/Renders/music-video.mp4" \
  --title "Neon Nights" --category "Music Video" --client "Indie Artist" \
  --role "Edit · Color" --download "https://youtu.be/your-full-video"

# Check everything is valid
python scripts/build_showcase.py validate

# Preview locally (opens your browser)
python scripts/build_showcase.py serve
```

> 💡 You can double-click `index.html` to preview it: `data/data.js` holds an embedded copy of the JSON. It's rewritten whenever you run `add`, `build` or `validate`, so run `python scripts/build_showcase.py validate` after editing the JSON by hand.

You can also edit `data/templates.json` and `data/projects.json` by hand. Any `thumbnail` / `preview` value can be a URL (YouTube thumbnails, Cloudinary, Bunny CDN and so on) or a local path.

**Template fields:** `id`, `title`, `category`, `software[]`, `aspect`, `resolution`, `duration`, `price` (`"Free"` or `"$19"`), `featured`, `includes`, `tags[]`, `description`, `thumbnail`, `preview`, `download`.

**Sell your templates:** put the project files (`.aep`, `.prproj`, `.drp`, `.mogrt`) on [Gumroad](https://gumroad.com), [Payhip](https://payhip.com) or Google Drive, and paste the link into `download`.

> 💡 GitHub rejects files over 100 MB. Keep only the short previews in the repo (the script makes them about 1–5 MB). Host full-length videos on YouTube or Vimeo and link to them with `--download`.

The sample entries use **original demo clips** in `media/demo/`, generated with FFmpeg (fractals, light leaks, cellular automata), so there's no third-party footage and no broken links. Regenerate them with `python scripts/build_showcase.py demo --force`, and replace them with your own work before you launch.

## 🎞️ Videos on this site

Every video lives in `media/`, and the paths are set in `data/*.json`:

| file | used for |
|---|---|
| `media/showreel/showreel.mp4` / `showreel-vertical.mp4` | Showreel section (the 9:16 version plays on phones held upright) |
| `media/templates/<id>/thumb.jpg` | Card image |
| `media/templates/<id>/preview.mp4` | 8-second muted hover preview |
| `media/templates/<id>/full.mp4` | 16:9 video in the pop-up player |
| `media/templates/<id>/vertical.mp4`, `square.mp4`, `portrait.mp4` | 9:16, 1:1 and 4:5 versions, picked with the **Size** buttons in the pop-up (each has a download link) |
| `media/grading/before.jpg` + `after.jpg` | Before/after colour-grading slider |

The `formats` list on each entry in `templates.json` / `projects.json` controls which sizes the pop-up offers.

## 3️⃣ Publish on GitHub Pages

```bash
git init
git add .
git commit -m "Launch portfolio"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/YOUR-USERNAME.github.io.git
git push -u origin main
```

Then on GitHub, go to **Settings → Pages → Source** and pick **GitHub Actions**.

The site goes live at `https://YOUR-USERNAME.github.io/` in about a minute, and every push redeploys it.

> If you name the repo `YOUR-USERNAME.github.io`, the site lives at the root URL. Any other repo name (for example `portfolio`) puts it at `https://YOUR-USERNAME.github.io/portfolio/`.

**Custom domain (optional):** add a `CNAME` file containing `www.yourdomain.com`, then point your DNS at GitHub ([docs](https://docs.github.com/pages/configuring-a-custom-domain-for-your-github-pages-site)).

## 🎨 Customizing the look

All colors live at the top of `assets/css/style.css`:

```css
--accent: #ff3b2f;    /* REC red: buttons, highlights */
--accent-2: #ffb800;  /* timecode amber */
```

The shader colors are in the inline `<script type="module">` at the bottom of `index.html` (`red`, `amber`, `blue`).

## License

MIT. Use it, remix it, make it yours.
