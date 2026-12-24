# Account setup for online play

You create the accounts, and Claude does the building. Everything here uses free plans. If a page asks for a payment card, stop and check before entering one.

Menu names were checked against each service's own help pages on 24 December 2026. If a page looks different, look for the closest name.

## Status: done on 24 December 2026

| Part | Result |
|---|---|
| GitHub | [aitest0728-lab/runes-mahjong-king](https://github.com/aitest0728-lab/runes-mahjong-king), public. Every push to `main` runs the tests, then publishes to <https://aitest0728-lab.github.io/runes-mahjong-king/> |
| Supabase | Project `runes-mahjong-king` in Singapore, Free plan. Tables, rules and the private `media` folder were added from `supabase/migrations` |
| Google sign-in | Switched on. The app is still in testing: publishing needs a home page and privacy policy link, which come in stage 3 |
| Cloudflare | Free account. The game server runs at `runes-mahjong-king.aitest0728.workers.dev`. `npm run deploy` in `apps/server` updates it, and `add-secret-key.cmd` saves the Supabase secret key |

The public values are in `apps/web/src/config.ts` and `apps/server/wrangler.jsonc`. The steps below are kept for reference.

---

## What each account is for

| Account | Used for |
|---|---|
| GitHub (you have this) | Stores the code and hosts the website |
| Supabase | Player accounts, ranks, saved builds and private media |
| Google Cloud | The "Sign in with Google" button |
| Cloudflare | Free account. The game server runs at `runes-mahjong-king.aitest0728.workers.dev`. `npm run deploy` in `apps/server` updates it, and `add-secret-key.cmd` saves the Supabase secret key |

## Keep these secret

Never paste these into chat, a file in this project, or GitHub:

- Supabase **database password**
- Supabase **secret key** (starts with `sb_secret_`)
- Google **client secret**
- Any account password

Save the database password in your password manager. The other two can be looked up or replaced later.

---

## Part 1: GitHub repository

1. Sign in to GitHub as `aitest0728-lab`.
2. Click **+** in the top right, then **New repository**.
3. Set **Repository name** to `runes-mahjong-king`.
4. Choose **Public**. Free GitHub accounts need this for GitHub Pages.
5. Leave the README, .gitignore and license options **off**. The repository must be empty.
6. Click **Create repository**.
7. In the new repository, open **Settings**, then **Pages** in the sidebar.
8. Under **Build and deployment**, set **Source** to **GitHub Actions**.

Your website address will be:

```
https://aitest0728-lab.github.io/runes-mahjong-king/
```

**Before the first upload:** each saved change carries your name and email, and in a public repository anyone can see them. To hide your email, open GitHub **Settings**, then **Emails**, and turn on the option to keep it private. Copy the `noreply` address shown there and send it to Claude.

---

## Part 2: Supabase project

1. Go to [supabase.com](https://supabase.com) and sign up. Signing in with GitHub is easiest.
2. Create a new project on the **Free** plan.
3. Name it `runes-mahjong-king`.
4. Let it generate a **database password**, and save it in your password manager.
5. For the region, choose **Southeast Asia (Singapore)** or **Northeast Asia (Tokyo)**. There is no Hong Kong region, and it can't be changed later.
6. Create the project and wait for it to finish.
7. Open **Settings**, then **API Keys**. Copy the **publishable key** (starts with `sb_publishable_`).
8. Click **Connect** at the top of the project and copy the **Project URL**.

The publishable key is designed to be public, so it's fine to send to Claude.

**Good to know:** free projects pause after 1 week without use. You wake them from the Supabase dashboard, and nothing is lost.

---

## Part 3: Sign in with Google

### 3a. Get the callback address from Supabase

1. In your Supabase project, open **Authentication**, then **Providers**, then **Google**.
2. Copy the **callback URL** shown there. Keep this tab open.

### 3b. Create the Google sign-in

1. Go to [console.cloud.google.com](https://console.cloud.google.com) and create a project named `runes-mahjong-king`.
2. Search for **Google Auth Platform** and open it. If asked, click through the first-time setup:
   - App name: `Runes Mahjong King`
   - Support email: players can see this on the sign-in screen, so use one you don't mind sharing
   - Audience: **External**
3. Don't upload a logo. It can trigger a review that takes several days.
4. Open **Data Access** and check that only these three scopes are listed: `openid`, `userinfo.email` and `userinfo.profile`. Add `openid` if it's missing.
5. Open **Clients** and click **Create**.
6. Choose **Web application** and name it `Website`.
7. Under **Authorized JavaScript origins**, add both:

```
https://aitest0728-lab.github.io
```

```
http://localhost:5173
```

8. Under **Authorized redirect URIs**, paste the callback URL from step 3a.
9. Create it. Google shows a **client ID** and a **client secret**.

### 3c. Connect the two

1. Back in the Supabase tab, paste the **client ID** and **client secret** into the Google provider page.
2. Turn the provider on and save.
3. In Google Auth Platform, **Audience** has a **Publish app** button. It stays greyed out until the **Branding** page is complete, so this waits until the site is online. Friends can sign in before then, because the game only asks for basic details. Only people with your invite code will get into the game.

### 3d. Tell Supabase where the game lives

1. In Supabase, open **Authentication**, then **URL Configuration**.
2. Set **Site URL** to:

```
https://aitest0728-lab.github.io/runes-mahjong-king/
```

3. Under **Redirect URLs**, add both:

```
https://aitest0728-lab.github.io/runes-mahjong-king/
```

```
http://localhost:5173/**
```

---

## Part 4: Cloudflare

1. Go to [dash.cloudflare.com/sign-up](https://dash.cloudflare.com/sign-up/workers-and-pages) and create a free account.
2. Confirm your email address.
3. Open **Workers & Pages**.
4. Find **Your subdomain**. If you want a different name, click **Change** beside it. It will be part of the live server's address, so players may see it.

You don't need to buy a domain or create a Worker. Claude sets up the Worker in Stage 3.

---

## What to send Claude

Copy this, fill it in, and paste it into the chat:

```
GitHub repo name:
GitHub noreply email (optional):
Supabase Project URL:
Supabase publishable key (sb_publishable_...):
Cloudflare subdomain (....workers.dev):
Google sign-in connected in Supabase: yes / no
OK to commit and push to GitHub: yes / no
```

## What happens in Stage 3

1. Claude builds the accounts, invite codes, rooms and live tables, and tests them on your computer first.
2. Two steps will need you, in the Terminal panel:
   - **Sign in to Cloudflare**, which opens your browser for you to approve.
   - **Enter the Supabase secret key** when the prompt asks for it. You paste it straight into the prompt, so Claude never sees it.
3. Claude asks before each upload to GitHub, Supabase or Cloudflare.
4. You get the first invite code and make yourself the owner.

## If something goes wrong

| Problem | Try this |
|---|---|
| Google says `redirect_uri_mismatch` | The callback URL in step 3b.8 must match Supabase exactly |
| After signing in, you land on the wrong page | Check **Site URL** and **Redirect URLs** in step 3d |
| Google says the app isn't available to you | Check that **Audience** is External and the app is published |
| Supabase says the project is paused | Open the project in the dashboard and restore it |
| You pasted a secret somewhere by mistake | Replace it straight away: Supabase **Settings > API Keys**, or make a new secret for the client in Google |

## Sources

- [Supabase: Sign in with Google](https://supabase.com/docs/guides/auth/social-login/auth-google)
- [Supabase: API keys](https://supabase.com/docs/guides/api/api-keys)
- [Supabase: Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
- [Supabase: Pricing](https://supabase.com/pricing)
- [Google: Manage app audience](https://support.google.com/cloud/answer/15549945)
- [Cloudflare: workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/)
- [Cloudflare: Secrets](https://developers.cloudflare.com/workers/configuration/secrets/)
- [GitHub: Publishing source for Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
- [GitHub: Creating a repository](https://docs.github.com/en/repositories/creating-and-managing-repositories/creating-a-new-repository)
