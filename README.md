# Ishan Sidhaye: personal website

A small, minimalist site for writing, a wiki, work and about pages, with a private editor.

**Live:** https://ishansidhaye.vercel.app

## Features

- Blog posts and interlinked wiki notes, with "Linked from" lists and drafts
- "Who am I?" card with an editable photo (crop and zoom)
- Editable social links and email in a fixed footer
- Light and dark mode, Inter Light font, phone-friendly layout
- Private online editor with GitHub sign-in
- RSS feed

No framework and no database. The content is Markdown files, and `build.js` turns them into static pages.

## Run locally

Needs [Node.js](https://nodejs.org).

    npm install
    npm run dev     # preview at http://localhost:3000
    npm run build   # output in dist/
    npm test

Refresh the browser after editing content or styles. After changing code
(`build.js`, `serve.js`, `lib/`), stop the preview with Ctrl+C and start it again.

## Editing content

Editor: `/sidhaye-29-ishan-is-admin/`
([online](https://ishansidhaye.vercel.app/sidhaye-29-ishan-is-admin/) or
[local](http://localhost:3000/sidhaye-29-ishan-is-admin/)).

| To change | Do this |
|---|---|
| Blog post or wiki note | **New post** or **New note**, or pick an existing one |
| Home, About, Work, section intros | Pick it under **Pages** |
| Intro text, photo, social links, email | **who-am-i** under Pages |

- **Save** online makes a commit, and Vercel rebuilds the site in a minute or two.
- **Save** locally changes the files on your computer only. No login.
- New posts and notes start as **drafts**. Untick "Draft" to publish.
- **Text** is the page content. **Summary** is only the short line shown in lists and search results.
- Link pages with `[[Title]]` or `[[Title|label]]`.
- Markdown basics: `## Heading`, `**bold**`, `_italic_`, `[text](https://...)`.

The editor uploads only the card photo. Put other images in `public/images/`, push them,
and use `![description](/images/name.jpg)`.

## Publishing code changes

    git add .
    git commit -m "Say what changed"
    git pull --rebase
    git push

The `git pull --rebase` brings down anything saved in the online editor.

## Folders

| Path | What it holds |
|---|---|
| `content/` | All writing. `writing/` is the blog, `wiki/` is notes |
| `public/` | Files served as they are: styles, scripts, images, the editor page |
| `api/` | Online sign-in and saving (runs on Vercel) |
| `lib/` | Code shared by the build, the editor and the API |
| `test/` | Automated tests |
| `build.js` | Builds the site |
| `serve.js` | Local preview |
| `site.config.js` | Site name, address and menu |
| `vercel.json` | Hosting settings |

Colours and fonts are in `public/style.css`.

The editor's folder name is its address. To rename it, also update `api/auth.js`,
`vercel.json` and this file.

## History and restoring

Every save is a commit. To restore a page, open the file on GitHub, click **History**,
copy the old version and save it in the editor. Deleted text stays in the history,
so keep the repository private and never commit anything secret.

## Vercel setup (one time, or to set it up again)

1. Push this folder to a **private** GitHub repository.
2. Import it in Vercel.
3. GitHub → Settings → Developer settings → OAuth Apps → New.
   Homepage: the site address. Callback URL: `https://YOUR-SITE/api/auth`.
   Leave wildcard matching off. Generate a client secret.
4. GitHub → Developer settings → Fine-grained tokens → New.
   Repository access: only this repository. Permission: Contents, read and write.
5. In Vercel → Settings → Environment Variables, add these for **Production** only:

   | Name | Value |
   |---|---|
   | `GITHUB_CLIENT_ID` | from step 3 |
   | `GITHUB_CLIENT_SECRET` | from step 3 |
   | `GITHUB_TOKEN` | from step 4 |
   | `GITHUB_REPO` | `your-username/your-repository` |
   | `ADMIN_GITHUB_ID` | the number after "id" at `https://api.github.com/users/YOUR-USERNAME` |
   | `SESSION_SECRET` | output of `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |

   `GITHUB_BRANCH` is optional and defaults to `main`.

6. Redeploy, then open the editor and sign in.

If the site address changes, update `site.config.js` and both addresses in the OAuth App.

## If something goes wrong

| Problem | Check |
|---|---|
| A saved post is missing | Is it still marked Draft? Has Vercel finished rebuilding? |
| "The editor is not set up" | An environment variable is missing. Add it and redeploy |
| "This account is not allowed" | `ADMIN_GITHUB_ID` doesn't match the signed-in account |
| Sign-in fails after changing address | Update the OAuth App's addresses |
| Saving stops working | The GitHub token may have expired or been deleted |
| "This page changed since you opened it" | Copy your text, reopen the page and paste it |

Keep two-factor authentication on for GitHub. Never put keys or secrets in a file in this folder.
