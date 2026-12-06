# Publish the bundles to a CDN

This guide tells you how the widget bundles reach a public CDN. The
release workflow builds the bundles, minifies them, and commits them to a
`dist` branch. Public CDNs serve any file from a public GitHub
repository, so the branch is the only infrastructure.

There are no accounts, no credentials, and no servers.

## 1. The URL layout

The `dist` branch holds one directory per version:

```text
dist (branch)
├── README.md
├── 0.1.0/
│   ├── dcr-widgets.js
│   ├── dcr-widgets.min.js
│   ├── dcr-search-box.js
│   ├── dcr-search-box.min.js
│   ├── dcr-catalog-list.js
│   └── dcr-catalog-list.min.js
└── 0.2.0/
    └── ...
```

Each release publishes two forms of each bundle. The `.min.js` file is
for a page. The plain `.js` file is readable, for a person who debugs a
problem.

An embedder uses one exact version:

```html
<script type="module"
  src="https://cdn.jsdelivr.net/gh/dictyBase/dcr-widgets@dist/0.1.0/dcr-search-box.min.js">
</script>
<dcr-search-box></dcr-search-box>
```

The same files come from two other CDNs. The content is identical,
because all three read the same branch:

```text
https://cdn.statically.io/gh/dictyBase/dcr-widgets@dist/0.1.0/dcr-search-box.min.js
https://esm.sh/gh/dictyBase/dcr-widgets@dist/0.1.0/dcr-search-box.min.js?raw
```

Use jsDelivr first. Statically is a replacement if jsDelivr has a
problem.

## 2. What the workflow does

The file is `.github/workflows/release.yml`. A push of a tag shaped
`v1.2.3` starts it.

1. Run the standard gate check: lint, typecheck, test, and build.
2. Reject a tag that does not match the version in `package.json`.
3. Reject a tag whose commit is not an ancestor of `master`.
4. Build the three bundles.
5. Minify each bundle with `esbuild` and keep the plain file too.
6. Check out the `dist` branch, or create it on the first release.
7. Reject a version that the branch already holds.
8. Commit the new version directory and push the `dist` branch.
9. Clear the jsDelivr cache for the new files.
10. Request each minified file through jsDelivr until it answers.
11. Write the published URLs to the run summary.

The workflow uses the automatic `GITHUB_TOKEN`. There is nothing to
configure.

A push from `GITHUB_TOKEN` does not start another workflow, so the commit
on the `dist` branch cannot cause a loop.

## 3. Why the build minifies the bundles

Vite builds this project in library mode. In that mode Vite keeps the
whitespace, because a consumer normally bundles the code again. These
widgets go straight into a page, so the workflow adds a minify step.

Measured on `dcr-search-box.js`:

| Form | Size | With gzip |
| --- | --- | --- |
| Vite output | 80.4 KB | 22.0 KB |
| After `esbuild --minify` | 64.7 KB | 20.0 KB |

The CDN applies gzip or brotli during transfer. Do not commit a `.gz`
file or a `.br` file.

## 4. Publish a release

Development happens on `develop`. A release tag comes from `master`.

```bash
# 1. Set the version on develop. The tag must agree with this value.
yarn version --new-version 1.0.0 --no-git-tag-version
git add package.json
git commit -m "chore(release): 1.0.0"
git push origin develop

# 2. Wait for the develop run to pass, then move master forward.
gh run watch -R dictyBase/dcr-widgets --exit-status
git push origin develop:master

# 3. Tag master and push the tag.
git fetch origin master
git tag v1.0.0 origin/master
git push origin v1.0.0
```

Watch the release run:

```bash
gh run watch -R dictyBase/dcr-widgets --exit-status
```

## 5. Verify the result

Confirm that the CDN compresses the transfer:

```bash
curl -sI -H 'Accept-Encoding: br, gzip' \
  'https://cdn.jsdelivr.net/gh/dictyBase/dcr-widgets@dist/1.0.0/dcr-search-box.min.js' \
  | grep -i -E 'HTTP/|content-encoding|content-type'
```

The response must show status 200 and `content-encoding: br` or
`content-encoding: gzip`.

Measure the bytes that a browser downloads:

```bash
curl --compressed -s -o /dev/null -w 'Transferred: %{size_download} bytes\n' \
  'https://cdn.jsdelivr.net/gh/dictyBase/dcr-widgets@dist/1.0.0/dcr-search-box.min.js'
```

Load a widget in a page and confirm that it renders.

## 6. Limits of this setup

- jsDelivr caches a branch reference for up to 12 hours. The workflow
  clears the cache for the new files, but a stale answer is possible for
  a short time.
- The three CDNs read the same GitHub repository. They give redundancy
  of delivery, not redundancy of the origin.
- A published version is permanent. To remove a bad version, delete its
  directory from the `dist` branch and publish a new version.
- The `dist` branch grows with each release. Each version adds about 400
  KB of files.
