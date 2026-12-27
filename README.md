# ishansidhaye.com

A small static site: writing, wiki, work and about.

## Run

    npm install
    npm run dev     # preview at http://localhost:3000, refresh after edits
    npm run build   # output in dist/

## Write

Open `/sidhaye-29-ishan-is-admin` (locally: http://localhost:3000/sidhaye-29-ishan-is-admin/). Create a post or note, then Save.
New pages start as drafts; untick "Draft" to publish.

- On your computer, Save changes the files in `content/`. No login.
- Online, you sign in with GitHub. Save makes a commit and Vercel rebuilds the site.

Once the site is online, edit there. If you also edit on your computer, run `git pull` first.

Images go in `public/`. Link pages with `[[Title]]` or `[[Title|label]]`.

## Settings

Site name, address and menu are in `site.config.js`. Colours and fonts are in `public/style.css`. Readers can switch light/dark and font from the header.

## Publish on Vercel (one time)

1. Create a **private** GitHub repository and push this folder to it.
2. In Vercel, import that repository. Note the address it gives you.
3. GitHub → Settings → Developer settings → OAuth Apps → New.
   Homepage: your site address. Callback URL: `https://YOUR-SITE/api/auth`.
   Note the Client ID and generate a client secret.
4. GitHub → Developer settings → Fine-grained tokens → New.
   Repository access: only this repository. Permission: Contents, read and write.
5. In Vercel → Settings → Environment Variables, add these for **Production** only:

   | Name | Value |
   |---|---|
   | `GITHUB_CLIENT_ID` | from step 3 |
   | `GITHUB_CLIENT_SECRET` | from step 3 |
   | `GITHUB_TOKEN` | from step 4 |
   | `GITHUB_REPO` | `your-username/your-repository` |
   | `ADMIN_GITHUB_ID` | the number after "id" at https://api.github.com/users/YOUR-USERNAME |
   | `SESSION_SECRET` | a long random string: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |

6. Redeploy, then open `https://YOUR-SITE/sidhaye-29-ishan-is-admin/`.

If you move to your own domain, update the two addresses in the OAuth App.
The token expires on the date you pick; when saving stops working, make a new one.
Turn on two-factor authentication for GitHub. Never put these values in a file in this folder.

## Test

    npm test
