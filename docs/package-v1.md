# Magenta portable package v1

[Native document](document.md) · [Manifest schema](package-v1.schema.json) · [Reference file](../test/fixtures/files/package-v1.magentapack) · [Roadmap](../ROADMAP.md)

**Frozen for alpha.8.** The extension is `.magentapack`. The project uses
`application/vnd.magenta.package+zip` as a MIME hint. A reader must
verify the container and manifest even with a matching file name and MIME
type. Generic ZIP files are outside the file picker contract.

The default `.magenta` file remains UTF-8 JSON with embedded Base64
originals. Export that format for alpha.7. Renaming a package cannot
convert it. This specification covers one complete local snapshot.
Server revisions, recovery drafts, undo, active selection, camera, account
details, storage handles and collaboration sessions stay outside the file.

## Entries

| Exact entry | Count | Contents | Writer |
| --- | ---: | --- | --- |
| `manifest.json` | 1 | UTF-8 package header and asset table | DEFLATE 1 |
| `document.json` | 1 | UTF-8 native scene with `"assets":[]` | DEFLATE 1 |
| `assets/N` | 0–4,096 | Original PNG, JPEG, GIF or WebP bytes | STORE |
| `thumbnail.png` | 0–1 | Disposable PNG preview | STORE |

Both JSON entries are objects. Writers emit UTF-8 without a BOM and
unique member names. Readers accept STORE or raw DEFLATE for JSON.
Compression level, timestamps, entry order and chunk boundaries carry
no document semantics. Writers use level 1 based on the [compression
measurements](alpha-8-compression.md). A thumbnail is independent of the
asset table and never substitutes for an original. A writer may omit it.
Omit or regenerate a stale preview after editing.

## Manifest and identity

```json
{
  "format": "magenta-package",
  "version": 1,
  "resources": [
    { "id": "first", "path": "assets/0" },
    { "id": "second", "path": "assets/0" }
  ]
}
```

The [schema](package-v1.schema.json) describes field types. No additional
fields are defined. The following cross-entry constraints also apply.

- Preserve the native asset array order. Each nonempty ID occurs once
  and remains distinct from the document and object IDs. An empty table
  is valid, including for a scene without images.
- Assign consecutive decimal paths starting at zero in order of first
  appearance. No signs, leading zeroes, file extensions or URLs. A later
  ID may reuse any earlier path. Paths are local to one archive and may
  change on the next save. Objects and paint layers always refer to IDs.
- Every path resolves to exactly one nonempty entry. Every original
  entry appears in the table. Writers share byte-identical originals
  without merging IDs. Byte equality determines sharing, including for
  independent input buffers. No image re-encoding is required.
- The [native reader](../app/javascript/document.ts) validates the scene
  with the ordered resources supplied separately. Its document version
  evolves independently of the package version. Alpha.8 accepts native
  versions 1–35 with their existing constraints. Scene v1 has no images.
  Inline originals, dangling references and unsupported versions fail.
- Changes to required entries, manifest fields or interpretation require
  a new package version. A reader must reject unsupported versions without
  replacing the current document or dropping unknown data on save.

## ZIP profile and limits

Use a single-disk ZIP32 with a single central directory and a final
22-byte end record. Local records are contiguous from byte zero to the
directory. Each is referenced exactly once. Entry names are the
case-sensitive ASCII paths above. Directory entries, duplicate paths,
extra fields, comments, encryption, ZIP64 and trailing data are outside
v1. Treat entries as data in memory and never extract to filesystem paths.

Required extraction version is at most 2.0. Allowed general-purpose bits
are 1 and 2 for DEFLATE options, 3 for a data descriptor and 11 for UTF-8.
Local and central names, methods and flags must agree. CRC-32, compressed
size and uncompressed size must agree with the central directory.
With bit 3 set, the local values are zero and the values follow the data
in a 16-byte descriptor starting with signature `0x08074b50`. Validate
the actual expanded length and CRC-32 of every entry.

| Alpha.8 limit | Maximum |
| --- | ---: |
| Archive and sum of uncompressed entries, each | 128 MiB |
| Entries including metadata and preview | 4,099 |
| Resource IDs | 8,192 |
| Scene JSON | 32 MiB |
| Manifest JSON and thumbnail, each | 1 MiB |
| Original, each | 64 MiB |
| Thumbnail side | 1,024 px |
| Original side | 16,384 px |
| Pixels per original | 67,108,864 |
| Pixels summed over original paths | 134,217,728 |

MiB means 1,048,576 bytes. Check directory sizes before expansion and
bound the actual output while inflating. Dimensions must be positive.
Reject a malformed preview when present. Verify PNG chunk boundaries,
checksums, image data and the end marker. Readers with `createImageBitmap`
also decode the preview and release the bitmap. Header checks precede
image decoding. Before installing a document, the editor must decode originals
and check their actual dimensions. Do not display an undecoded preview.
These are local acceptance limits. The existing server limit of 32 MiB
applies to reconstructed JSON including Base64 and all logical IDs.
A small package can exceed it. Keep local export available in that case.

## Editor integration boundary

The [file controller](../app/javascript/files/packages.ts) connects the
picker, menu and drops to the [async adapter](../app/javascript/files/package.ts)
through a [persistent worker](../app/javascript/package_worker.mjs).
The controller uses the existing storage `Payload` and the editor's
`Drawing` representation. The editor renders a fresh 480 × 300 transparent PNG
with CanvasKit for the first page with visible layers, fitting the static
artwork with a 12 px inset. Blank documents get a transparent image.
An unchanged revision reuses the PNG. The [thumbnail cache](../app/javascript/thumbnail.ts)
can repaint just the affected regions after local edits. It is scoped
to one open document and never becomes part of the archive.
When the active page matches the preview page, the editor may downsample
complete transparent [viewport tiles](alpha-8-tiles.md). The fit stays
the same. Pixel sampling can vary by zoom, device and rendering backend.
The [package worker](alpha-8-save-latency.md) encodes straight RGBA
as an 8-bit PNG. Compression and filter choices can vary by encoder.
Imported thumbnails are discarded. A rendering failure permits saving
without a preview. Cancelling during rendering stops the whole save.

1. Read with `packageFormat.read(payload, { signal })`. Stage the candidate
   separately. The adapter checks ZIP structure, sizes, CRCs, header
   dimensions, resource links and native scene validity. It returns
   `{ content, assets, thumbnail }`. Keep binary originals shared.
   Stage decoded images alongside the active cache before committing. Dispose of staged
   resources on failure. Only then change the canvas, destination,
   history and recovery state.
2. Save an immutable committed snapshot. Use
   `packageFormat.write(name, drawing, options)` for a downloadable Blob
   or `packageFormat.writeTo(drawing, sink, options)` for streaming.
   The sink consumes or copies each chunk before its promise resolves.
   The caller closes the sink on success and aborts it on failure.
   On write, `onProgress` receives cumulative compressed bytes written.
   `onPacking` reports consumed and total input bytes. On read,
   `onProgress` reports the archive offset after each verified entry.
   Check cancellation before committing and mark only the saved revision
   clean. Keep the current server destination when exporting a local copy.
3. Distinguish cancellation from `PackageError` codes `archive`, `limit`,
   `integrity`, `manifest`, `version`, `scene` and `image`. Preserve sink
   errors. Cancelling terminates the worker and discards its pending
   download. The next operation starts with a fresh mirror. The [integrated measurements](alpha-8-packages.md)
   include validation and preview costs. The [indexed prototype](alpha-8-indexed.md)
   uses a trusted-input reader and a different output sink.

## Compatibility checks

The [867-byte reference package](../test/fixtures/files/package-v1.magentapack)
was produced independently with ZIP local sizes and CRCs. It contains two
pages, two image IDs sharing one PNG, a non-ASCII name and a thumbnail.
The streaming writer uses descriptors. Compressed bytes may vary.
Both variants must import with identical scene JSON,
asset IDs, original bytes and preview bytes.

The [failure tests](../test/browser/packages.mjs) open a package and edit
it offline. After each rejected file, interruption or simulated download
failure they compare the active JSON, both IndexedDB stores and dirty
state, then undo and redo the last edit. A retry must save a readable
package. A rejected import during a Team session must leave the next edit
attached to the original server file. A browser download confirms only
that the request started. Disk failures after handoff are outside the
editor's download API.

```sh
node --test test/javascript/package_format.test.mjs
node --test test/browser/package_format.mjs
bin/check-packages
bin/check-package-compatibility
```
