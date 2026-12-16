# BHANU / Animated GitHub profile

This is a complete profile README project for [Bhanu-dev1996](https://github.com/Bhanu-dev1996). It contains 16 SVG cards, each in light and dark mode, with no scripts, remote images, or remote fonts inside the SVGs.

## Set up on Windows

1. Install Node.js 22.12 or newer and Git.
2. Clone your **public profile repository**, not an ordinary repository. It must be named exactly like your GitHub username:

   ```powershell
   git clone https://github.com/Bhanu-dev1996/Bhanu-dev1996.git
   cd Bhanu-dev1996
   ```

3. Extract the ZIP and copy its contents into that repository root (including the hidden `.github` folder and `.gitignore`). Keep any existing files you need.
4. Edit only `profile/config.json` to change your name, role, location, photo crop, projects, social URLs, stack or palette. A copy of your public GitHub avatar is included as `profile/avatar.jpg`. Change `photo.source` to another relative image path or an HTTPS image URL if desired. If you prefer Instagram, replace the Portfolio entry with name Instagram, icon instagram and your real Instagram URL. Check the About statements and public contact email before publishing.
5. Run:

   ```powershell
   npm ci
   npm run fetch
   npm run render
   npm run check
   npm run preview
   ```

6. Open http://localhost:4173. The preview shows both light and dark modes. Use Ctrl+C to stop the preview. You can also open `preview.html` directly after rendering.
7. Check the changes before committing:

   ```powershell
   git status
   git add README.md profile .github/workflows/profile-cards.yml .gitignore package.json package-lock.json SETUP.md
   git commit -m "feat: add animated pixel profile"
   git push origin main
   ```

## Real statistics and automatic refresh

The initial cards deliberately display **Sample data** on activity, languages, and contribution streak until a successful GitHub GraphQL fetch. There are no real-looking, unlabeled fabricated numbers.

Your workflow runs once per day at 03:23 UTC (08:53 IST), when manually started, and when profile source/config changes on main. It installs exact dependencies using the included lockfile, receives the repository's built-in `GITHUB_TOKEN`, refreshes data, renders, checks all 32 SVGs, and commits generated files only when changed. No personal access token or additional secret is required for its intended public-data query. If the GitHub repository settings deny workflow write permission, enable read/write permissions under Settings → Actions → General. Branch protections can still prevent the workflow from pushing.

After your first push, go to the repository's Actions tab → Refresh profile cards → Run workflow. Wait for the run to complete and refresh your GitHub profile. The workflow's live GraphQL request must be tested in your repository; this package was generated without an authenticated GitHub API token.

To fetch on your own Windows machine, set an authorized GitHub token in PowerShell temporarily (never put it in config or commit it):

   ```powershell
   $env:GITHUB_TOKEN = "YOUR_TOKEN"
   npm run fetch
   npm run render
   npm run check
   Remove-Item Env:GITHUB_TOKEN
   ```

With no token, the fetch exits successfully without changing data. An API failure with a token exits nonzero to avoid quietly replacing valid data with samples. Cached API data is ignored by Git. Do not use an elevated token for private data if you plan to publish these cards.

## Metric definitions

- Commits, PRs and issues: GitHub contribution collection totals for the rolling 365-day period, as exposed for this profile by the API.
- Stars and repositories: aggregate stars received by, and number of, owned public repositories (including forks). Followers: GitHub follower count.
- Languages: byte totals across all owned public non-fork repositories. Five largest language groups plus Other, allocated to 100 squares using largest-remainder rounding; tiny groups can round to zero.
- Streak: consecutive calendar dates with one or more contributions within the fetched range. A zero contribution on the current date does not end yesterday's streak before the day finishes. Streaks are limited to the displayed year, not lifetime.
- About hashes are the first seven hexadecimal characters of SHA-1 of each statement; the statements are personal updates, not actual Git commits.

## Notes

Cards are standalone SVG images with a per-card WOFF2 JetBrains Mono subset, embedded simple-icons paths (or line icons), and 12-second CSS animations. Users who prefer reduced motion see the finished static card. GitHub controls image rendering and caching, so an animation may begin at any point in its loop or remain static depending on the viewer.

The included profile avatar is an offline copy so deterministic rendering does not require repeated downloads. The theme and portrait crop are adjustable in config.json. Use the public avatar with your own permission, and choose your own contact links.
