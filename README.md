# Mathematical notes

A compact static mathematics blog with English articles, mathematical notation and interactive figures. The name and sample articles do not determine the notebook's final topic.

## Run locally

Use Node.js 24, as specified in `.node-version`. Run installed tools with:

```sh
npx --no-install astro dev
```

Open `http://localhost:4321`. Articles and components reload during development.

```sh
npx --no-install astro check    # Astro and TypeScript diagnostics
npx --no-install astro build    # Generate dist/
npx --no-install astro preview  # Serve the production build
```

In a fresh checkout, install the lockfile's versions first with `npm ci`. `npx` runs tools; it does not replace the installer or make the same packages safer. `--no-install` prevents downloading a missing tool when running a command.

## Write an article

1. Copy `templates/article.mdx` to `src/content/articles/my-article.mdx`.
2. Edit `title`, `description` and `date` (`YYYY-MM-DD`).
3. Set `draft: false` to include it in the site. Drafts are excluded from both the index and generated routes, including during development.
4. Write the body in Markdown. The filename determines its URL: `/articles/my-article/`.

Articles are sorted newest first. A future date does not schedule publication; `draft` controls inclusion. Metadata is validated at build time.

Use `$f(x) = x^2$` for inline mathematics and a separate block for displayed equations:

```md
$$
\int_0^1 x^2\,dx = \frac{1}{3}
$$
```

KaTeX generates HTML and MathML during the build. Reading equations needs no browser JavaScript. Review build messages and the preview before publishing. Fonts and styles are served locally, without an external CDN.

## Insert a figure

From an article directly inside `src/content/articles/`:

```mdx
import FunctionExplorer from '../../components/visualizations/FunctionExplorer';

What changes when the slope increases?

<FunctionExplorer client:visible />
```

`client:visible` generates initial HTML and loads the interactive code when the figure enters the viewport. The line explorer supports slope and intercept controls, a draggable point and reset. The point responds to arrow keys, Home, End, Page Up and Page Down. Without JavaScript, its initial drawing remains readable and its controls are disabled.

The sine-wave article uses a separate animation:

```mdx
import SineExplorer from '../../components/visualizations/SineExplorer';

<SineExplorer client:visible />
```

It uses `requestAnimationFrame` and SVG, with play, pause, restart and manual angle exploration. It starts paused and stops when it leaves the viewport or the tab becomes hidden. Manual controls remain available with reduced motion.

Keep explanations in MDX and each figure's logic in its own React/TypeScript component. Start with SVG; add Canvas or WebGL when an article needs them. MDX is executable author code, so do not publish unreviewed contributions from untrusted sources.

The KaTeX override keeps the math adapters on the same patched version as the site's math styles and fonts.

## Contents, progress and references

Article headings at levels 2 and 3 generate the contents list automatically. Its text toggle opens or closes the list. On desktop, the sidebar sits near the left edge; on narrow screens, it appears above the article.

A thin rail connects section markers. It fills continuously toward the next marker as you scroll, highlights the current section and reaches 100% at the end of the article. This needs a small browser script; the links and disclosures still work without JavaScript. Motion respects reduced-motion preferences.

Declare sources in the article's frontmatter, in citation order:

```yaml
references:
  - title: "NIST: trigonometric functions"
    url: "https://dlmf.nist.gov/4.14"
```

Insert the corresponding citation in MDX:

```mdx
import Citation from '../../components/Citation.astro';

Sine is a periodic function.<Citation n={1} />
```

Clicking `[1]` opens References and jumps to that entry. Its number returns to the citation, while its title opens the external source. Use each number once per article so return anchors remain unique. Articles without sources omit the References toggle.

## Structure and appearance

```text
src/
  content/articles/           English MDX articles
  components/visualizations/  Interactive figures
  components/                Article navigation and citations
  layouts/                   Page and article structure
  pages/                     Index, articles and 404
  styles/                    Reading, navigation and figures
  content.config.ts          Metadata validation
  site.ts                    Notebook name and description
public/                      Unprocessed static assets
templates/                  Authoring template, not published
tests/                      Browser tests
```

Change the name in `src/site.ts`, the index in `src/pages/index.astro` and typography/colors in `src/styles/global.css`. The site uses one Times-style family, STIX Two Text, served locally through Fontsource. It has no site header or decorative panels. The subtle warm background is a visual color choice, not a device-level blue-light filter.

## Verify

```sh
npx --no-install playwright install chromium
npx --no-install astro build
npx --no-install playwright test
```

Tests serve the real build on port 4323, independently of the development server. They cover desktop/mobile navigation, equations, keyboard input, dragging, animation, citations, reading progress, overflow and basic use without JavaScript. If browser system libraries are missing on Linux, use `npx --no-install playwright install --with-deps chromium`.

## Publish to GitHub Pages

1. Push these files to a GitHub repository with a `main` branch.
2. In **Settings → Pages → Build and deployment**, select **GitHub Actions**.
3. Run **Publish to GitHub Pages**, or push to `main`.

The workflow installs the lockfile, checks types, builds, tests and publishes `dist/`. It reads the domain and repository subpath from GitHub Pages, supporting both `user.github.io` and `user.github.io/repository/`.

To check a subpath locally:

```sh
SITE_URL=https://example.github.io BASE_PATH=/blog/ npx --no-install astro build
SITE_URL=https://example.github.io BASE_PATH=/blog/ npx --no-install astro preview
# Open http://localhost:4321/blog/
SITE_URL=https://example.github.io BASE_PATH=/blog/ npx --no-install playwright test
```

`SITE_URL` is the public origin; `BASE_PATH` is `/` or a path with leading and trailing slashes. Use the same values for build and preview. Internal links in MDX must respect that base:

```mdx
<a href={`${import.meta.env.BASE_URL}articles/another-article/`}>Another article</a>
```

Any static hosting service can serve `dist/`. Node is needed only for development and building. Production needs no running application server, database or secrets.
