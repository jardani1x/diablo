# Putting Velnias online, with accounts

The game works without any of this. Until `public/online.json` names a project, there is no sign-in button and heroes stay in the browser. With it, players can sign in and their heroes follow them from phone to computer.

What you need: a [Supabase](https://supabase.com) project (free to begin with), somewhere to put a folder of files, and about an hour. Google sign-in costs nothing. Apple's needs a paid developer account.

**Which sign-in to offer.** Start with **Google**: it is free, quick to set up, and does not run out. Add the **email code** next, for everyone without Google; it needs a mail service of your own first. Add **Apple** when you have a developer account and a reason: it is the nicest on an iPhone, but its secret has to be made anew every six months, or sign-in with Apple stops. The game shows a button only for what is switched on, so any of them can be added later without touching the game.

(Everything about Supabase was checked against its own pages on 24 December 2026. The screens at Google and Apple were not clicked through; their buttons may be named a little differently.)

## Where this copy stands

The project **Velnias** exists on Supabase's free plan, the database is set up, and `public/online.json` names it. Its rules were tried in the project itself, as a player, as another player and as a stranger: 27 of 27 held. Parts 1 and 6 are done. The game is online. Before anybody can sign in, three things are left, and only the owner of the accounts can do them:

1. Enter the game's address in Supabase (part 2). It is <https://jardani1x.github.io/diablo/>, served by GitHub Pages.
2. Make a Google client and enter it in Supabase (part 3).
3. Try it on two devices (part 7). Signing in to this project over the internet has not been tried yet.

Until then the title page shows the sign-in button, says that no way in is open yet, and the game plays without it.

## 1. The database

1. Make a project at supabase.com. Pick a region near your players and keep the database password somewhere safe; the game never needs it.
2. Open **SQL Editor**, paste all of [`supabase/migrations/20261224000000_velnias.sql`](../supabase/migrations/20261224000000_velnias.sql) and run it once.

That makes two tables, `heroes` and `vaults` (the shared stash). The database itself makes sure that nobody can read or change anyone else's, that a phone with old news cannot write over newer progress, and that nobody can fill it up: 60 living heroes and 120 kB each.

## 2. Where the game will live

Any host for plain files will do: Cloudflare, Netlify, Vercel, GitHub Pages, your own server. Build with `npm run build`; the result is `dist/`. It must be served over **https**. `_headers` (Cloudflare; Netlify reads such a file too) and `vercel.json` (Vercel) set the security headers; elsewhere, copy the lines over if you can.

**GitHub Pages**, which this copy uses, is free for a public repository:

1. `tools/pages.sh --push` builds the game and puts it, alone, on the branch `gh-pages`. Pages sends no headers of our choosing, so this build carries its security rules in the page.
2. GitHub switched Pages on by itself when a branch of that name arrived. If it does not: **Settings → Pages → Build and deployment**, source **Deploy from a branch**, branch **gh-pages**, folder **/ (root)**, Save.
3. A minute or so later the game is at `https://<account>.github.io/<repository>/`. For a later version, step 1 is enough.

To take it down again: the same page, **Unpublish site**. GitHub asks for no more than about 100 GB a month; a first visit fetches 28 MB on a phone and up to 53 MB on a computer, so that is some two to three thousand new players a month. Pages may not be used to run a business.

**Moving somewhere else, or making the repository private.** On GitHub's free plan a private repository has no Pages: the moment it is made private, [the game goes offline](https://docs.github.com/en/pages/getting-started-with-github-pages/unpublishing-a-github-pages-site). So the order matters:

1. Put the game on the new host and play it there.
2. Enter the new address in Supabase (below), and in the Google client if there is one (part 3).
3. Only then make the repository private.

**Cloudflare**, step by step. It takes the finished game from the branch `gh-pages`, the same one that GitHub Pages serves, so nothing is built there and no key changes hands. One `tools/pages.sh --push` brings both up to date.

1. Make a free account at [dash.cloudflare.com](https://dash.cloudflare.com).
2. **Workers & Pages → Create application**, and connect the GitHub repository. Let Cloudflare into this one repository only.
3. Fill in:
   - *Project name*: `velnias`
   - *Build command*: leave it empty
   - *Deploy command*: `npx wrangler deploy`, as it stands
4. In the project, **Settings → Build → Branch control**: *Production branch* to `gh-pages`, and preview builds of other branches **off**.
5. **Deployments**: run it again, and play it at the address it gives, `velnias.<your part>.workers.dev`. Look at your part before you hand the address out: it can be changed under **Workers & Pages**.

The preview builds matter. With them on, Cloudflare tries every branch, and what comes of it lies at an address of its own; on the other branches that would be the source of the game, also after the repository has been made private.

What to serve is written in two files that `tools/pages.sh` puts on the branch. `wrangler.jsonc` says that the branch itself is the game. `.assetsignore` keeps `.git` out, the history of the branch, which would lie open otherwise. If the branch was made before they were there, say the same by hand, with these two commands:

- *Build command*: `printf '.git\n.wrangler\n' >> .assetsignore`
- *Deploy command*: `npx wrangler deploy --assets . --latest`

Without the first the second fails, because the history is larger than Cloudflare takes; nothing gets out by accident.

The game was tried on Cloudflare's own local server (`wrangler dev`): it opens, plays, keeps itself for playing without a network, hands out nothing of `.git`, and answers wrong addresses with a page that leads back.

Taking money: Cloudflare's [terms](https://www.cloudflare.com/terms/) forbid collecting card details on a site that uses its free services. Sell through a shop or a payment page of somebody else's (itch.io, Stripe's own checkout page), never with a form in the game.

What the free plans allowed in December 2026, as their own pages had it:

| | How much a month | What that is in new players | Mind |
| --- | --- | --- | --- |
| Cloudflare | [Files are free and not counted](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) | Not limited by that | No file over 25 MiB, no more than 20,000. The game has about 250, the largest under 6 MB |
| Netlify | [300 credits](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/): 20 for a gigabyte, 15 for putting up a version, 2 for ten thousand requests | About 500 on phones or 280 on computers, fewer with every new version | When the credits are used up, the site is off until the next month |

Two things do not move along. Heroes of players who are not signed in stay in their browser under the old address; they can be carried over with *Copy this character out* and *Bring someone in*. And a copy that somebody made while the repository was public stays theirs.

Then in Supabase, under **Authentication → URL Configuration**:

- **Site URL**: the address of the game, such as `https://velnias.example/`
- **Redirect URLs**: the same address again, exactly, with the slash at the end. Add `http://localhost:5173/` too if you want to try it on your own computer.

## 3. Google

In the [Google Auth Platform](https://console.cloud.google.com/auth/overview), in a project of its own:

1. **Branding**: the name Velnias, your email, the address of the game.
2. **Audience**: choose *External*, then **publish** the app. Left in testing, only the people you list by hand can sign in.
3. **Data Access**: the scopes `openid` (add it by hand), `userinfo.email` and `userinfo.profile`. Nothing more; other scopes can mean a long review.
4. **Clients**: create one of the type **Web application**.
   - *Authorised JavaScript origins*: the address of the game without anything after the name, such as `https://velnias.example`
   - *Authorised redirect URIs*: the callback that Supabase shows, `https://<your project>.supabase.co/auth/v1/callback`
5. In Supabase, **Authentication → Providers → Google**: switch it on and paste the client ID and the client secret there. ([Supabase's own steps](https://supabase.com/docs/guides/auth/social-login/auth-google))

At first Google's page names your `supabase.co` address, not Velnias. To change that, have the name and picture verified under *Branding* (a few working days), or give the Supabase project a domain of your own.

The email code is not offered: `online.json` lists only `google` under `ways`. When part 4 is done, add `"email"` there.

## 4. The email code

**First connect a mail service of your own** under **Authentication → SMTP Settings**, such as Resend, Postmark or Brevo. Without one, Supabase writes only to members of your own team, two letters an hour, on every plan ([Supabase on SMTP](https://supabase.com/docs/guides/auth/auth-smtp)). And on the free plan, a project made since June 2026 cannot change its letters until this is done ([on templates](https://supabase.com/docs/guides/auth/auth-email-templates)).

Then:

1. **Authentication → Providers → Email**: on, with **Confirm email** on.
2. **Authentication → Emails**: put [`supabase/templates/code.html`](../supabase/templates/code.html) into **both** "Confirm sign up" and "Magic link or OTP". A first-time player gets the first one, everybody else the second. The letter shows a code to type and a link to press. The letters that come with Supabase hold only a link, and the game asks for a code.
3. **Authentication → Rate Limits**: raise the number of letters an hour to what you expect.

## 5. Apple (when you want it)

1. You need the Apple Developer Program, a paid yearly membership.
2. In *Certificates, Identifiers & Profiles*, make an **App ID** with *Sign in with Apple* (leave the field for server-to-server notifications empty), then a **Services ID**. Give the Services ID the domain `<your project>.supabase.co` and the return address `https://<your project>.supabase.co/auth/v1/callback`.
3. Make a **key** for Sign in with Apple and download the `.p8` file. Apple gives it out only once, and you need it again for every new secret.
4. Turn it into a client secret with the generator on [Supabase's page for Apple](https://supabase.com/docs/guides/auth/social-login/auth-apple), and paste the Services ID and the secret into **Authentication → Providers → Apple**. The generator does not work in Safari; use Chrome or Firefox.
5. **Put a repeating reminder in your calendar, every five months.** The secret lasts at most six, and then sign-in with Apple fails for everybody.

Apple lets people hide their address. If you send email from your own mail service, register it with Apple's private relay or those players will not get it.

## 6. Tell the game

Put the project's address and its **publishable** key into `public/online.json`. Both are under **Connect** and **Settings → API Keys**. (An old *anon* key works too, but Supabase means to retire those in early 2027.)

```json
{ "url": "https://<your project>.supabase.co", "key": "sb_publishable_...", "ways": ["google"] }
```

`ways` lists what to offer: `google`, `apple`, `email`. A button appears only for what is in this list **and** switched on in Supabase. Leave the list out to offer everything that is switched on.

Both may be public; the database's own rules do the guarding. **Never** put a secret key (`sb_secret_...` or `service_role`), the Google secret or Apple's `.p8` file in this repository or in this file. They belong in Supabase's settings and nowhere else.

The file is read each time the game starts, so on the server it can be changed without a new build. If your Supabase project has a domain of its own, add it after `https://*.supabase.co` in the security headers.

## 7. Try it

1. Play for a minute without signing in, then sign in. It should offer to bring your hero along.
2. Sign in on a second device. The hero is there.
3. Turn the network off, play on, turn it on again. The progress catches up.
4. Account → sign out. Once everything is online, none of that account's heroes are left on the device. Heroes of a guest stay.

## On a phone

In Safari: Share, then **Add to Home Screen**. In Chrome, use the *Install* button on the title page. The game then opens full screen and also without a network. It keeps itself up to date: a newer version is fetched in the background and offered on the title page.

On an iPhone, the installed game has a store of its own. Heroes made in Safari are not in it unless the player has signed in, in both.

## Things to know

- **Free projects go to sleep** after a week in which hardly anybody plays ([Supabase](https://supabase.com/docs/guides/platform/free-project-pausing)). You get a letter about a week before. Players can go on playing, on the device; saving online starts again when you wake the project, which you can do for up to a year. Projects on a paid plan do not sleep.
- **Two devices at once.** If the same hero is played on two devices without a network between them, both versions are kept, and the player is told. Nothing is ever merged or thrown away silently. The stash is the exception: it is merged, thing by thing.
- **What is stored**: the hero, the stash, and what the sign-in brings (an email address, and a name from Google or Apple). A player can delete all of it from the account page. If you open the game to the public, you need a privacy page that says so; Google asks for its address too.
- **Cheating.** A hero is worked out on the player's own device, so a player can edit their own. Nobody else is affected: there is no trade and no ranking.

## Checking it without a project

`tools/cloud/` runs the same server software on your own computer: real Postgres, Supabase's own sign-in server and its data service, with a stand-in for the post office and for the Google and Apple pages.

```sh
python3 tools/cloud/fetch.py  <folder>   # once: Supabase's server programs
node tools/cloud/stack.mjs    <folder>   # leave it running
node tools/cloud/rules.mjs    <folder>   # tries to read, change and break other people's saves
node tools/cloud/play.mjs     <folder>   # signs in, plays, cuts lines, signs out, in a real browser
```
