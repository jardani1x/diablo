# Putting Velnias online, with accounts

The game works without any of this. Until `public/online.json` names a project, there is no sign-in button and heroes stay in the browser. With it, players can sign in and their heroes follow them from phone to computer.

What you need: a [Supabase](https://supabase.com) project (free to begin with), somewhere to put a folder of files, and about an hour. Google sign-in costs nothing. Apple's needs a paid developer account.

**Which sign-in to offer.** Start with **Google and the email code**. Google is free, takes about fifteen minutes and never expires. The email code is for everyone without Google. Add **Apple** when you have a developer account and a reason: it is the nicest on an iPhone, but its secret runs out every six months and sign-in with Apple then stops until you make a new one. The game shows a button only for what is switched on, so any of them can be added later without touching the game.

## 1. The database

1. Make a project at supabase.com. Pick a region near your players and keep the database password somewhere safe; the game never needs it.
2. Open **SQL Editor**, paste all of [`supabase/migrations/20261224000000_velnias.sql`](../supabase/migrations/20261224000000_velnias.sql) and run it once.

That makes two tables, `heroes` and `vaults` (the shared stash). The database itself makes sure that nobody can read or change anyone else's, that a phone with old news cannot write over newer progress, and that nobody can fill it up: 60 living heroes and 120 kB each.

## 2. Where the game will live

Any host for plain files will do: Cloudflare Pages, Netlify, Vercel, GitHub Pages, your own server. Build with `npm run build`; the result is `dist/`. It must be served over **https**. `_headers` (Netlify, Cloudflare) and `vercel.json` (Vercel) set the security headers; elsewhere, copy the lines over if you can.

Then in Supabase, under **Authentication → URL Configuration**:

- **Site URL**: the address of the game, such as `https://velnias.example/`
- **Redirect URLs**: the same address again, exactly, with the slash at the end. Add `http://localhost:5173/` too if you want to try it on your own computer.

## 3. The email code

Under **Authentication → Emails**, put [`supabase/templates/code.html`](../supabase/templates/code.html) into **both** "Confirm signup" and "Magic link". A first-time player gets the first one, everybody else the second. The letter shows a code to type and a link to press.

**Before you invite anyone, connect a mail service of your own** under **SMTP Settings**. The one built in only writes to members of your Supabase team, about twice an hour ([Supabase on SMTP](https://supabase.com/docs/guides/auth/auth-smtp), [on limits](https://supabase.com/docs/guides/auth/rate-limits)).

## 4. Google

1. In the [Google Cloud console](https://console.cloud.google.com), make a project and fill in the consent screen: the name Velnias, your email, the address of the game. It needs only the basic email and profile scopes.
2. **Publish** it. Left in testing, only the people you list by hand can sign in.
3. Make an OAuth client of the type **Web application**. Under *Authorised redirect URIs* put the callback that Supabase shows, `https://<your project>.supabase.co/auth/v1/callback`.
4. In Supabase, **Authentication → Providers → Google**: switch it on and paste the client ID and the client secret there. ([Supabase's own steps](https://supabase.com/docs/guides/auth/social-login/auth-google))

Google's page will name your `supabase.co` address, not Velnias, unless you buy a domain of your own for the Supabase project. That is how it works for everyone; it is not a fault.

## 5. Apple (when you want it)

1. You need the Apple Developer Program, a paid yearly membership.
2. In *Certificates, Identifiers & Profiles*, make an **App ID** with *Sign in with Apple*, then a **Services ID**. Give the Services ID the domain `<your project>.supabase.co` and the return address `https://<your project>.supabase.co/auth/v1/callback`.
3. Make a **key** for Sign in with Apple and download the `.p8` file. Apple gives it out only once.
4. Turn it into a client secret with the generator on [Supabase's page for Apple](https://supabase.com/docs/guides/auth/social-login/auth-apple), and paste the Services ID and the secret into **Authentication → Providers → Apple**.
5. **Put a reminder in your calendar for five months from now.** The secret lasts at most six months, nothing warns you, and then sign-in with Apple fails for everybody.

Apple lets people hide their address. If you send email from your own mail service, register it with Apple's private relay or those players will not get it.

## 6. Tell the game

Put the project's address and its **publishable** key (older projects: the *anon* key) into `public/online.json`:

```json
{ "url": "https://<your project>.supabase.co", "key": "sb_publishable_..." }
```

Both may be public; the database's own rules do the guarding. **Never** put the secret (`service_role`) key, the Google secret or Apple's `.p8` file in this repository or in this file. They belong in Supabase's settings and nowhere else.

The file is read each time the game starts, so on the server it can be changed without a new build. If your Supabase project has a domain of its own, add it after `https://*.supabase.co` in the security headers.

## 7. Try it

1. Play for a minute without signing in, then sign in. It should offer to bring your hero along.
2. Sign in on a second device. The hero is there.
3. Turn the network off, play on, turn it on again. The progress catches up.
4. Account → sign out. No heroes are left on that device.

## On a phone

In Safari: Share, then **Add to Home Screen**. In Chrome, use the *Install* button on the title page. The game then opens full screen and also without a network. It keeps itself up to date: a newer version is fetched in the background and offered on the title page.

On an iPhone, the installed game has a store of its own. Heroes made in Safari are not in it unless the player has signed in, in both.

## Things to know

- **Free projects go to sleep** after a week in which nobody plays ([Supabase](https://supabase.com/docs/guides/platform/free-project-pausing)). Players can go on playing, on the device; saving online starts again when you wake the project.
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
