# Contributing to Magenta

[Overview](README.md) · [Roadmap](ROADMAP.md) · [Editor guide](docs/editor.md)

A small reproducible document, a clearer explanation of a tool or a regression
test can be as useful as a code change.

## Set up a checkout

Install the versions in [`.ruby-version`](.ruby-version) and [`.node-version`](.node-version)
with Bundler and npm. From the project root, run

```sh
bin/setup --skip-server
bin/dev
```

Open [localhost:3000](http://localhost:3000). The development process watches
the editor bundle. Reload the page after a rebuild. The renderer and fonts
are served locally.

## Find the relevant code

| Area | Starting point |
| --- | --- |
| Canvas, camera and startup | [application.ts](app/javascript/application.ts) |
| Drawing gestures, selection and history | [editor.ts](app/javascript/editor.ts), [keys.ts](app/javascript/keys.ts) |
| Geometry and nested frames | [geometry.ts](app/javascript/geometry.ts), [frames.ts](app/javascript/frames.ts) |
| Paint and effects | [appearance.ts](app/javascript/appearance.ts), [effects.ts](app/javascript/effects.ts) |
| Document validation and animation | [document.ts](app/javascript/document.ts), [animation.ts](app/javascript/animation.ts) |
| File formats and storage adapters | [formats.ts](app/javascript/files/formats.ts), [storage.ts](app/javascript/files/storage.ts) |
| Server file access | [Controller](app/controllers/server_files_controller.rb), [model](app/models/server_file.rb) |
| Interface and styles | [Editor view](app/views/editor/show.html.erb), [stylesheet](app/assets/stylesheets/application.css) |

## Check a change

```sh
npm run build
npm run typecheck
npm test
bin/rails test
```

For editing changes, try the interaction at different zoom levels and verify
cancel, undo and redo. Use [Bloom](examples/bloom.magenta) as a starting
document. For file changes, test older documents and check that saving and
reopening preserves editable content. Record format changes in the
[document guide](docs/document.md).

## Share a report or patch

- Describe the task, steps to reproduce it and what you expected to happen.
- Include the revision, operating system, browser and input device for gesture bugs.
- Use a synthetic example. Native files and SVGs can include complete source
  images, even when only a small crop is visible.
- Keep a patch focused. Describe user-visible changes, tests and remaining
  limitations. Include a small screenshot when the interaction is easier to show.
- Keep credentials, cookies and private workspace data out of public reports.
