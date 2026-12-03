# Cloud sync setup (about 5 minutes, works from a phone)

VCE Study Hub keeps all data in your browser by default. To share the same records between your phone and computer, connect it to a free **Supabase** project that you own.

## Why Supabase

- Free tier is plenty for one student (one small JSON row per account).
- Built-in email + password sign-in.
- **Row Level Security** means the public key in the app can only ever reach the signed-in user's own row, so no secret keys are needed in the website.

## Steps

1. **Create a project.** Go to <https://supabase.com>, sign in (e.g. with GitHub) and tap **New project**. Pick the *Sydney* region, choose a strong database password (store it in your password manager; the app never needs it).
2. **Create the table.** In the project, open **SQL Editor → New query**, paste the whole of [`supabase/schema.sql`](../supabase/schema.sql), and tap **Run**. You should see "Success. No rows returned".
3. **Copy the public connection details.** Open **Project Settings → API** (or **Connect**):
   - **Project URL** – looks like `https://abcd1234.supabase.co`
   - **Publishable key** (`sb_publishable_…`) or the legacy **anon public** key (`eyJ…`)

   ⚠️ Do **not** copy the `service_role` / secret key. The app refuses it.
4. **(Recommended) Set the site URL.** In **Authentication → URL Configuration**, set *Site URL* to
   `https://desilvafamily25-cmyk.github.io/vce-study-hub/` so confirmation emails link back to the app.
5. **Connect the app.** In VCE Study Hub open **Settings → Cloud sync**, paste the URL and publishable key, tap **Save connection**, then **Create account** with your email and a password (8+ characters). Confirm the email if asked, then **Sign in**.
6. **On your other device**, repeat step 5 using **Sign in** (same email and password).

Your existing local data is merged into the cloud the first time you sign in, so nothing is lost.

## Optional: skip step 5's paste on every device

Add two repository **variables** (not secrets – these values are public by design):
GitHub → repo **Settings → Secrets and variables → Actions → Variables → New repository variable**

| Name | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | your Project URL |
| `VITE_SUPABASE_ANON_KEY` | your publishable / anon key |

Then re-run the **Test, build & deploy** workflow (Actions tab → workflow → *Run workflow*). The app will be pre-connected and you just sign in.

## How syncing works

- Every change is saved locally first, then pushed a few seconds later.
- When you open or return to the app it pulls and merges.
- Merging is per record: the most recently edited version wins; deletions are remembered so they don't reappear.
- The sync badge in the header shows status; tap it to sync immediately.
