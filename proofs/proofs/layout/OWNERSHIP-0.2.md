# Layout ownership in Carve 0.2

`Ownership02.v` models which block takes a line below a list item under the
Carve 0.2 block rules
([spec/0.2/syntax-blocks.md](https://github.com/markup-carve/carve/blob/8d4bd6530fece8d0ba2823f426faf373464f5ec9/spec/0.2/syntax-blocks.md)
at carve 0.2.0). The models below extend it to nested items, list
markers, the other containers and indentation. The 0.1 model in `Ownership.v`
keeps checking the 0.1 lane.

## What changed from 0.1

spec/0.2 has no boundary table (0.1's CARVE-P0-003). Three rules decide the
traces instead:

- An open paragraph takes every line that is not an interrupter, at any
  column (C2-B-012). A heading, a quote, a definition and a `%%` comment are
  not interrupters (C2-B-024).
- A comment-only line is not seen by block structure (C2-B-137). Its comment
  goes to the open leaf (C2-B-138), so it neither ends the item paragraph nor
  counts as a blank line.
- With no paragraph open, a line belongs to the item whose marker it is
  indented past, measured from the marker column (C2-B-025). The content
  column plays no part.

An unclosed `%%%` opens a comment block that runs to the end of its container
(C2-B-014, C2-B-111). The 0.1 model read it as a line comment.

## The model

Lines are classified, not parsed: text (including headings, quotes and
definitions), blank, comment-only line, a table row or thematic break, a bare
comment fence, and a list marker at the list's column. `owner` says whether the
last line lands in the item, outside it, or in an open comment body. The marker
column is a parameter; the traces use column 0.

These theorems compile without assumptions:

| Theorem | Clause |
|---|---|
| `comment_line_unseen`, `comment_lines_unseen`, `comment_lines_keep_owner` | C2-B-137 |
| `lazy_line_any_column` | C2-B-012, C2-B-024 |
| `unparagraphed_line_by_marker_column` | C2-B-025 |
| `interrupter_by_marker_column` | C2-B-025, C2-B-228 |
| `blank_closes_paragraph` | C2-B-013 |
| `closed_item_stays_closed` | C2-B-026 |
| `unclosed_comment_fence_takes_the_rest`, `comment_body_ends_with_its_item` | C2-B-111 |
| `comment_fence_closes_unowning_item` | C2-B-014, C2-B-026 |

## Nested items

`Nested02.v` replaces the single item by a chain of nested items and says which
of them hold a line and which close. Its lines are text, blank, comment-only and
interrupter.

| Theorem | Clause |
|---|---|
| `innermost_owner`, `open_items_are_the_owners`, `deeper_line_keeps_more_items` | C2-B-025, C2-B-026 |
| `lazy_line_closes_nothing` | C2-B-012 |
| `interrupter_as_without_paragraph` | C2-B-228 |
| `step_closes_from_inside`, `closed_items_stay_closed`, `run_keeps_nesting` | C2-B-026 |
| `comment_lines_unseen` | C2-B-137 |
| `single_item_step`, `single_item_run` | On one item it is `Ownership02.v` |

`open_items_are_the_owners` says that C2-B-025 and C2-B-026 agree: closing items
from the inside leaves open exactly those whose marker the line is indented past.

## List markers

`Lists02.v` adds list markers: a marker opens a list, continues one or is text
of the open paragraph. A list's column is the marker column of its latest item.

| Theorem | Clause |
|---|---|
| `marker_reads_next_deeper_list`, `marker_left_of_every_list` | C2-B-030, C2-B-049, C2-B-054, C2-B-055 |
| `marker_past_every_list_nests`, `read_marker_never_lazy`, `lazy_marker_is_text` | C2-B-015, C2-B-024 |
| `other_kind_opens_a_new_list`, `three_blanks_end_the_list` | C2-B-050, C2-B-052 |
| `step_keeps_nesting`, `reachable_states_are_nested` | C2-B-025, C2-B-026 |
| `unmarked_step` | Without markers it is `Nested02.v` |

## Containers

`Containers02.v` holds items, quotes, divs, descriptions, terms and footnotes in
one stack, with the bodies of code fences and comment blocks. It gives each line
the containers that hold its text and the line that opened each of them.

| Theorem | Clause |
|---|---|
| `quotes_take_marks`, `unmarked_line_is_in_no_quote` | C2-B-032 |
| `lazy_text_closes_nothing` | C2-B-012 |
| `text_stays_with_its_owners` | C2-B-025, C2-B-026 |
| `comment_line_unseen` | C2-B-137 |
| `owned_body_line_is_not_read` | C2-B-112 |
| `closer_closes_no_container`, `body_ends_with_its_container` | C2-B-109, C2-B-111 |
| `marker_outside_the_quote_is_text` | C2-B-020 |
| `marker_in_a_div_is_text` | C2-B-235 |

Captions, headings, attribute lines, region markers, line blocks, tables and
inline parsing are outside the model.

## Indentation

`Indent02.v` shows that stripping an item's content column and then the fence's
indent (C2-B-027, C2-B-029) leaves the indent past the opener.

## Generated documents

For every model the runner writes documents, reads the answer from the carve-js
0.2.0 tree and lets Rocq check that the model gives the same one: all short
documents over the model's alphabet, and reproducible random ones of up to eight
lines. A document that differs is named in the error.

`Containers02.v` also runs on the C2-B clause cases of the spec. Each line keeps
its marks and column and gets a label as its text. The 125 cases whose lines all
have a shape in the model are in `spec-cases-0.2.json`; refresh them with
`node scripts/layout-0.2/spec-cases.mjs <carve checkout> <commit>`.

One known difference is not in the generated set: carve-js ends a footnote or
description at a list marker below a quoted list (markup-carve/carve#7636). The
model follows C2-B-020 there.

## Traces

`cases-0.2.mjs` reads the seventeen 0.1 traces of `cases.mjs` under 0.2, each
with the clauses it rests on. The runner classifies every source line itself,
generates one Rocq example per trace and compares the owner with carve-js
0.2.0 (the `carve-next2` dependency). All seventeen agree. Seven read
differently from 0.1:

| Trace | 0.1 | 0.2 | Clause |
|---|---|---|---|
| `post-blank-between-base-and-content` | outside | item | C2-B-025 |
| `interrupter-rejects-claim` | outside | item | C2-B-024 |
| `unmatched-comment-fence-is-line-comment` | item | comment body | C2-B-111 |
| `comment-does-not-retain-interrupter` | outside | item | C2-B-137, C2-B-024 |
| `content-comment-does-not-retain-base-follower` | outside | item | C2-B-137 |
| `consecutive-comments-end-at-content` | outside | item | C2-B-137 |
| `outside-comment-cannot-reopen-item` | outside | item | C2-B-137 |

The trace names describe the 0.1 reading and are kept so the two sets line up.

## Run the checks

```sh
opam exec -- npm run proof:layout:0.2
```

`npm test` runs the engine comparison without a proof compiler.
