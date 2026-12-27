# Carve compatibility

Cross-format AST adapters, tests and measured reports for Carve. The website
shows coverage, source examples, mapped trees, exported source, diagnostics and
pinned revisions for each run.

- [**Website**](https://markup-carve.github.io/carve-conformance/compat/)
- [Full methodology and adapter boundaries](tests/external-compat/README.md)
- [Source roundtrip through HTML, Carve against remark, turndown and pandoc](tests/roundtrip/README.md)

The suite lives independently of the Carve specification repository. It measures
nine external parser targets through pinned JavaScript, PHP and Rust Carve
engines: mdast, hast, commonmark.js, cmark, djot.js, Docutils, Asciidoctor.js,
MD4C and Pandoc. Foreign adapters run through JavaScript. All three engines
check the public importers, mapped AST, JSON interchange, Carve source and HTML.
See [current findings](docs/findings.md) for reproduced engine differences.

## What the report means

Supported fixtures check Carve's AST schema, semantic structure, rendered HTML,
Carve source, JSON interchange and foreign source round trips. Markdown, HTML
and Djot also exercise each engine's public source importer on supported fixtures
without authored AST expectations. The importer record compares its fidelity
report with rendered structure:

- `reported`: structure was lost and the report names a loss.
- `unassessed`: structure was lost and only `fidelity-unverified` was reported.
- `silent-loss`: structure was lost with a clean report.
- `false-loss`: structure was kept but the report names a loss.
- `ok`: structure was kept without a named loss.

Supported fixtures fail on `silent-loss` or `false-loss`. `unassessed` passes the
honesty check unless the engine and format are listed in
[`resources/importer-assessment.json`](resources/importer-assessment.json).
Existing rendering assertions still apply. The assessment lists start empty.
Add a format to an engine's list once it ships construct-level diagnostics for
that format, per [carve#2792](https://github.com/markup-carve/carve/issues/2792).
From then on, `unassessed` fails as an unassessed importer. Reports include the
assessment file's SHA-256 hash.

Loss fixtures require a diagnostic code, fidelity and exact AST path, a valid
fallback tree and retained readable content. A passing loss case records a
known boundary; it does not mean the feature survived unchanged. Empty matrix
cells are outside that target's declared fixture coverage.

The report is a measurement of the listed cases and versions, not a percentage
of all possible documents. Foreign source spans are not Carve spans. List
layout and heading levels have documented boundaries. Asciidoctor's inline tree also has to match a separate DocBook conversion.
Both conversions share Asciidoctor's parser.

## Run locally

Use Node 24 or newer and Python 3.12 or newer. The JavaScript and Python readers
are pinned. Native reader versions are recorded in each report.

```sh
npm ci
npm test
mkdir -p reports
npm run compat:javascript -- --report=reports/javascript.json
npm run compat:published-mcp-receipt
```

The MCP receipt check installs the current npm release in a clean temporary
directory and checks a captioned table with row and column spans. Set
`CARVE_MCP_PACKAGE_SPEC` to an absolute package tarball path to test a release candidate.
The registry check requires carve-mcp 0.2.0 or later (receipt version 2).

For all nine readers and three engines on Ubuntu, install Rust with Cargo,
PHP 8.3 or newer, and the native dependencies below:

```sh
sudo apt-get install php-cli php-xml cmark libmd4c-dev libmd4c-html0-dev
python3 -m venv .cache/python
.cache/python/bin/pip install -r scripts/compat/requirements.txt
mkdir -p .cache/compat reports
cc -std=c99 -Wall -Wextra -Werror \
  "-DCARVE_MD4C_VERSION=\"$(dpkg-query -W -f='${Version}' libmd4c0)\"" \
  scripts/compat/md4c-driver.c -lmd4c -lmd4c-html \
  -o .cache/compat/md4c-driver
npm run compat:provision
npm run test:engines
CARVE_PANDOC=.cache/pandoc/bin/pandoc \
CARVE_COMPAT_PYTHON=.cache/python/bin/python \
  npm run compat:check -- --report=reports/latest.json
```

`CARVE_CMARK`, `CARVE_MD4C_DRIVER` and `CARVE_PANDOC` select native executables.
The provisioner downloads Pandoc 3.11 with a verified archive checksum and
builds the pinned Rust engine with its lockfile. PHP runs through a small
autoload driver. `--engines=javascript` selects the reference engine alone;
native selections must include JavaScript to provide the mapped baseline.
`--tools=mdast,djot` measures a narrower selection and records every unmeasured
target. Missing readers fail the full sweep instead of becoming skips.
`npm run test:engines` runs the tests in `tests/engines/`, which call carve-php
and carve-rs 0.2 directly; an engine that is not provisioned at its pin fails
them.

## Carve 0.2 reference trees

A second lane measures the same supported cases against the Carve 0.2 tree
contract. Its adapters (`scripts/compat/trees-0.2.mjs`, `tools-0.2.mjs`) build
0.2 trees straight from the foreign parsers. They never call an engine's
migration code, so a migration bug cannot hide in the reference tree
([ruling on #22](https://github.com/markup-carve/carve-conformance/issues/22)). Every tree validates against `resources/ast-schema-0.2.json`,
vendored from the carve revision in `resources/provenance-0.2.json`, and
its root carries `astVersion` `"3.0"`.

For each case and reader the lane compares the mapped tree with the carve-js
0.2 parse of the case's Carve source, then checks JSON interchange, the
envelope, the written Carve source and the rendered HTML. Where a 0.1 source
reads differently in 0.2, `tests/external-compat/cases-0.2.json` holds the 0.2
spelling. A reader that cannot reach the 0.2 reading is declared there with the
clause that decides it, and a declaration fails once the difference stops
reproducing. Cases that only this lane measures are listed there as `added`,
and roundtrip spellings that only 0.2 has, such as `{widths="30,50"}`, as
`variants`.

Tables map to the 0.2 groups (`table_head`, `table_body`, `table_foot`), one
`cell_paragraph` per inline cell, a `table_column` per column and a block
`caption`. The cases with an authored tree carry their 0.2 tree in the same
file, with the writer diagnostics and source changes it produces pinned beside
it. `scripts/compat/exporters-0.2.mjs` writes a 0.2 tree back to each foreign
format, and every supported case reads the exported source again and compares
it with the reference. The losses in `losses.json` run in both directions.
Where the 0.1 spelling, tree or path of a loss differs in 0.2, `cases-0.2.json`
holds the 0.2 one under `losses`. A loss the 0.2 tree can hold, such as a
caption with blocks (C2-A-081), is listed there as retired and must read
without a loss while keeping the structure it names. `addedLosses` holds the
export losses of nodes that only 0.2 has: a leaf extension line is exported as
a paragraph, and a snippet use as the text of its definition.

carve-php and carve-rs run on the same inputs at their 0.2 pins, with carve-js as
the oracle. Every distinct reference tree goes through `decodeTree` and
`encodeTree`, `write` (with its diagnostics) and `render`, and every Carve
source of a case goes through `parse` and `encodeTree`. carve-php is called
through `scripts/compat/php-next2-driver.php`, carve-rs through `carve call`,
both at the `php-next2` and `rust-next2` pins in `resources/engines.json`. An
output that differs from carve-js is listed under `engines` in the report with
the input, both outputs and every case that produced the input. A difference
is a measurement, not a failure: it is never declared away, and it does not
change the exit status. An engine that cannot run does.

The lane also checks the report of `importDocument` against the structure the
import renders (`scripts/compat/importers-0.2.mjs`). Every passed supported
case without an authored tree, as in the 0.1 lane, of mdast (`gfm`), commonmark, cmark and md4c (`markdown`), djot and hast
(`html`) is imported from its foreign source by carve-js, carve-php and
carve-rs, each with its own importer. The imported Carve source is rendered by
carve-js and compared with the foreign rendering. An entry other than a hint names a loss (C2-M-080,
C2-M-083). A loss nobody reported (`silent-loss`) and a reported loss with the
structure intact (`false-loss`) are listed under `importers` in the report with
the input, the report, the written source and both structures. Like an engine
difference, they do not change the exit status.

The lane also runs the four measurements of the 0.1 lane below on 0.2
(`scripts/compat/measurements-0.2.mjs`), reported under `measurements`:

- **CommonMark spec and djot.js tests.** carve-js imports every example
  with `importDocument` (`markdown` or `djot`). carve-js, carve-php and carve-rs
  each render that Carve source (`totals`). Each engine also imports
  the example with its own `importDocument` and renders the result
  (`nativeTotals`). Every render is compared with the suite's HTML through the
  0.2 HTML reader, and the honesty outcome of the carve-js import report is
  counted as above. An engine that refuses a format is counted under `refused`
  with its message. carve-php reads Markdown and Djot through the
  optional `league/commonmark` and `php-collective/djot` packages, so the
  provisioner installs those two at the constraints of carve-php's
  `require-dev` and leaves the other dev packages out. The renders allow raw HTML, and
  destinations are compared as URLs. `tests/declared-0.2.json` lists the examples
  whose difference a 0.2 clause decides, with their 0.2 render. Exactly that render
  is counted as `declared`, and one
  that stops reproducing fails the run.
- **Source agreement.** The generated sources of the 0.1 lane are parsed and
  rendered by each engine. Trees are checked against the 0.2 schema, and their
  positions against the source length in UTF-8 bytes, the 0.2 offset unit.
- **Source roundtrip.** Carve goes through HTML, HTML with roundtrip carriers,
  Markdown (the `markdown` export, read back as `gfm`) and the canonical writer
  (`format`) on each engine. The returned source is read by carve-js. A variant case whose source no
  longer holds its spelling in 0.2, such as `~~~` fences or column widths
  written as separator dashes, is listed as not applicable instead of being
  measured.

Each measurement lists under `disagreements` every input on which the engines
that answered differ, with each engine's output. HTML is compared there on every element and
attribute an engine writes. Like the other engine differences, a disagreement
does not change the exit status. `--measurements=commonmark,djot` selects
measurements, and `--measurements=none` skips them.

```sh
npm run compat:provision
npm run compat:0.2 -- --report=reports/compat-0.2.json
# carve-js only
npm run compat:0.2 -- --engines=javascript
```

The website shows this report on its
[Carve 0.2 page](https://markup-carve.github.io/carve-conformance/compat/0.2.html).
The 0.2 report uses the Carve 0.2.2 specification and the 0.2.2 releases of
carve-js, carve-php and carve-rs. The main report preserves the 0.1 comparison.

## CommonMark spec examples

This measurement lane imports all 652 CommonMark 0.31.2 spec examples with each
selected Carve engine. Every engine's Carve output is rendered by the JavaScript
reference renderer and compared structurally with the spec's expected HTML.
The comparator removes renderer indentation before tags, collapses HTML whitespace
outside code, trims inline edges in paragraphs, headings, table cells, and definition
terms, and ignores Carve's generated heading IDs and section wrappers. Code whitespace,
including the final line break of a code block, remains significant.

Documented Carve rendering differences are listed in `tests/commonmark-spec/declared.json`.
Each declaration is rechecked by applying its named normalization to both the expected and the actual
semantic tree; only a matching comparison receives `declared` status. Reports flag
stale declarations when the original comparison already matches and insufficient
declarations when the normalized comparison still mismatches. A declaration with
an `engines` list covers only those importers, so one engine can drop a difference
the others still carry.

The default `pandoc-djot` baseline converts the same examples with pinned Pandoc
3.11 using `pandoc -f commonmark -t djot --wrap=preserve`, then renders the Djot
with pinned djot.js (`@djot/djot` 0.3.2). It uses the same HTML comparator and
shows what a general converter keeps. This is a reference point, not a target
for Carve. Pandoc has no fidelity report, so the baseline has no report class or
honesty outcome. Every row in this lane, Carve and baseline alike, renders with
raw HTML passthrough on. Pandoc writes raw HTML as Djot `=html` raw content, which
djot.js passes through.

Results are `match`, `mismatch`, `declared`, `not-comparable` when the HTML mapper cannot
represent the expected structure, or `failed` when importing fails. When the mapper can
represent the expected structure but not Carve's output, the result is `mismatch`. Importer
reports have three classes: `names-loss` names a degraded or dropped feature;
`unverified-only` has `fidelity-unverified` without a named loss; `clean` has
neither. Comparable HTML rows use `reported`, `unassessed`, `silent-loss`,
`unverified-loss`, and `ok`. HTML equality cannot disprove a loss of source whitespace or structured nodes.
The authored adapter fixtures retain their existing gated honesty checks;
`not-comparable` and `failed` rows have no honesty outcome. Totals count each
outcome, and `reportDisagreements` lists examples with different report classes
across the selected engines.

This lane measures all outcomes without gating on honesty. `unverified-loss`
means the HTML matches, or differs only by a declared rendering difference,
and the importer names a loss outside the comparison's
verified scope. It does not confirm or reject that diagnostic. Example 40 drops
a leading tab that this comparator ignores. An opaque HTML fallback can also
keep the rendered output while losing structured nodes. See the
[import evidence audit](IMPORT-EVIDENCE.md) for the measured cases.

```sh
CARVE_PANDOC=.cache/pandoc/bin/pandoc npm run compat:commonmark -- --report=reports/commonmark.json
```

The default selects JavaScript, PHP, and Rust. Use `--engines=javascript` for the
reference importer alone, or `--baselines=none` to omit the baseline. The library
function `runCommonmarkSpec` omits baselines unless `{ baselines: ['pandoc-djot'] }`
is supplied. Mismatches never fail this lane's CI step. Infrastructure
errors, including invalid vendored data, engine pin mismatches, missing or
incorrect Pandoc versions, and crashed drivers, fail the run. The report includes
every example and totals by engine, baseline, and spec section.
The site includes the report when present; `--commonmark=path` selects another file.
See [vendored data provenance and license](tests/commonmark-spec/README.md).

## Djot test examples

This measurement lane imports the 268 HTML examples from the pinned djot.js
functional suite with each selected Carve engine. It renders each engine's Carve
output with the JavaScript reference renderer and compares it with upstream's
expected HTML using the CommonMark lane's comparator. Both sides use generated
mode for Djot section wrappers and heading IDs. This also ignores authored
heading IDs, so the lane does not measure them. Divs are kept with their
attributes on both sides, so a lost or extra fenced div counts as a mismatch.
[`tests/djot-tests/declared.json`](tests/djot-tests/declared.json) declares three
documented differences, Carve's `role="math"` on math spans, a lone image
without `<p>`, and whitespace in a link or image destination written percent-encoded, with the
same re-check as the CommonMark declarations.

```sh
npm run compat:djot -- --report=reports/djot.json
```

The default selects JavaScript, PHP, and Rust; `--engines=javascript` selects
only the reference importer. Six examples with renderer options are excluded.
The upstream file list excludes `filters.test`. The report records exclusions,
totals by engine and file, report classes, honesty outcomes, and report class
disagreements. There are no baselines. An absent
`tests/djot-tests/declared.json` means no declarations.

Mismatches do not fail the CI measurement step. Invalid vendored data, engine
pin mismatches, and crashed drivers fail the run. The site includes
`reports/djot.json` when present; `--djot=path` selects another file.
See [vendored data provenance and license](tests/djot-tests/README.md).

## Build and preview the website

```sh
npm run site:build
npm run site:preview
```

Open `http://localhost:4173`. The builder requires a report with provenance;
it never substitutes sample results. For the CommonMark and Djot reports it also
compares the stored HTML of every row again and refuses a status that disagrees.
To build from another measured report:

```sh
npm run site:build -- reports/javascript.json
```

The site uses static HTML, CSS, SVG and JavaScript, with no external fonts,
analytics or runtime service. Sources and foreign HTML appear as text, not
executable markup. Browser checks cover desktop and mobile views, filters,
case permalinks, loss diagnostics, unavailable reports and HTML injection.

```sh
npx playwright install chromium
npm run test:site
```

## GitHub Actions and Pages

Pull requests run unit tests, provision all readers, measure compatibility,
build the website and run browser checks. They upload evidence and a site
artifact without publishing.

Pushes to `main`, daily schedules and manual runs publish through GitHub Pages.
Pages uses the GitHub Actions build type. The deployment environment is
`github-pages`; deployment runs only from `main`.

A comparison failure still produces a report and makes the workflow fail.
Once the site build and browser checks pass, that report can publish with the
failure visible. Setup, unit, build or browser failures prevent deployment.
The previous report stays available with its measurement date; the page flags
reports older than 48 hours.

## Revisions and upstream work

JavaScript is pinned in `package.json` and the lockfile. PHP, Rust and Pandoc
are pinned in `resources/engines.json`; reports include its hash. Rust binaries
also have a build manifest with the source revision and binary SHA-256. The AST schema is
a vendored snapshot whose source revision and license are recorded in
`resources/provenance.json`. Each report also includes its SHA-256 hash, the
hashes of the raw fixture files, tool versions, suite revision and measurement time.

Daily runs test the locked dependencies. Updating an engine, schema or reader
requires a reviewed dependency change and a new measured report. Keep the
schema snapshot and its provenance together when updating the contract.

`resources/clauses-0.2.json` records, for every 0.1 rule this lane cites,
whether it still holds in Carve 0.2 and which 0.2 clauses replace it. The lane
still measures 0.1; a test fails when the lane cites a rule the file does not list.

`resources/spans-0.2.json` records what the table span cases become under the
0.2 span rules (C2-B-172 to C2-B-174), measured through carve-js.
Refresh it with `node scripts/spans-0.2.mjs <built carve-js 0.2 checkout>`,
or add `--check` to compare. A test fails when a span case has no entry.

The pinned Djot writer cannot serialize hard breaks. A tested adapter workaround
keeps those cases measurable and emits a diagnostic. [Djot upstream PR #158](https://github.com/jgm/djot.js/pull/158)
merged the native fix on October 2, 2026. Remove the workaround only after a pinned version
contains it and the regression tests confirm it.

## License

MIT. The vendored Carve AST schema and migrated compatibility code retain the
license in [LICENSE](LICENSE).
