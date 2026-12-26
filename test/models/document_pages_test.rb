require "test_helper"

class DocumentPagesTest < ActiveSupport::TestCase
  setup do
    @base = { "format" => "magenta", "version" => 12, "id" => "abc", "name" => "Book", "objects" => [], "assets" => [] }
    @book = @base.merge("version" => 13, "pages" => [ { "id" => "a", "name" => "Cover" }, { "id" => "b", "name" => "End" } ],
      "objects" => [ { "id" => "outer", "type" => "frame", "pageId" => "a" },
        { "id" => "inner", "type" => "frame", "pageId" => "a", "parentId" => "outer" } ])
  end

  test "full snapshots reject page metadata in legacy files and fractional format versions" do
    space = Workspace.create!(kind: "personal", name: "Library")
    [ @book.merge("version" => 12), @base.merge("version" => 12.5), @base.merge("library" => {}),
      @base.merge("objects" => @book["objects"]), @book.merge("version" => 34.1) ].each do |bad|
      file = space.server_files.build(name: "Book", content: bad.to_json)
      assert_not file.valid?
      assert file.errors.of_kind?(:content, :invalid)
    end
  end

  test "width profiles require ordered samples with unique ids in version 35" do
    point = { "id" => "w", "at" => 0.5, "left" => 2, "right" => 1 }
    path = { "closed" => false, "nodes" => [ {}, {} ], "widths" => [ point ] }
    shape = { "id" => "line", "type" => "vector", "pageId" => "a", "paths" => [ path ] }
    file = @book.merge("version" => 35, "objects" => [ shape ])
    assert_equal file, JSON.parse(DocumentDelta.new(@book.deep_dup).apply(DocumentDelta.between(@book, file)))
    assert Workspace.create!(kind: "personal", name: "Library").server_files.build(name: "Book", content: file.to_json).valid?
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.merge("version" => 34)).validate_references }
    track = { "path" => %w[widthPoint w at], "keys" => [ { "time" => 1, "value" => 0.8 } ] }
    animated = file.merge("objects" => [ shape.merge("tracks" => [ track ]) ])
    assert_equal animated, JSON.parse(DocumentDelta.new(file.deep_dup).apply(DocumentDelta.between(file, animated)))
    track["keys"].first["value"] = 2
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(animated.deep_dup).validate_references }
    track["path"] = %w[widthPoint missing left]
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(animated.deep_dup).validate_references }
    [ { "at" => 0.7 }, { "id" => "b" }, { "id" => "b", "at" => 1, "left" => -1 } ].each do |change|
      path["widths"] = [ point, point.merge(change) ]
      assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).validate_references }
    end
  end

  test "blend deltas require compatible endpoints and an optional open guide" do
    effect = { "kind" => "blend", "steps" => 6, "x1" => 0, "x2" => 0, "y1" => -30, "y2" => 0 }
    group = { "id" => "blend", "type" => "group", "name" => "Blend", "rotation" => 0, "pageId" => "a", "vectorEffect" => effect }
    sources = %w[first last guide].map do |id|
      { "id" => id, "type" => "vector", "pageId" => "a", "parentId" => "blend",
        "paths" => [ { "closed" => id != "guide", "nodes" => [ {}, {} ] } ] }
    end
    file = @book.merge("version" => 31, "objects" => [ group, *sources ])
    assert_equal file, JSON.parse(DocumentDelta.new(@book.deep_dup).apply(DocumentDelta.between(@book, file)))
    assert Workspace.create!(kind: "personal", name: "Library").server_files.build(name: "Book", content: file.to_json).valid?
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.merge("version" => 30)).validate_references }
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.merge("objects" => [ group, *sources.drop(1) ])).validate_references }
    aligned = file.merge("version" => 32, "objects" => [ group.merge("vectorEffect" => effect.merge("alignToPath" => true)), *sources ])
    assert_equal aligned, JSON.parse(DocumentDelta.new(file.deep_dup).apply(DocumentDelta.between(file, aligned)))
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(aligned.merge("version" => 31)).validate_references }
    track = { "path" => %w[vectorEffect alignToPath], "keys" => [ { "time" => 0, "value" => false } ] }
    delta = { "objects" => { "put" => [ group.merge("tracks" => [ track ]) ] } }
    DocumentDelta.new(aligned.deep_dup).apply(delta)
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply(delta) }
    track["keys"][0]["value"] = "false"
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(aligned.deep_dup).apply(delta) }
    distribution = effect.merge("byDistance" => true, "spacing" => 55.5, "easeX1" => 0.42, "easeY1" => 0)
    spaced = file.merge("version" => 33, "objects" => [ group.merge("vectorEffect" => distribution), *sources ])
    assert_equal spaced, JSON.parse(DocumentDelta.new(file.deep_dup).apply(DocumentDelta.between(file, spaced)))
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(spaced.merge("version" => 32)).validate_references }
    { "spacing" => 0, "byDistance" => 1, "easeY1" => -0.1, "easeX2" => 1.01 }.each do |name, value|
      bad = group.merge("vectorEffect" => distribution.merge(name => value))
      assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(spaced.deep_dup).apply("objects" => { "put" => [ bad ] }) }
    end
    [ 0, 1.5, 129 ].each do |steps|
      delta = { "objects" => { "put" => [ group.merge("vectorEffect" => effect.merge("steps" => steps)) ] } }
      assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply(delta) }
    end
  end

  test "blend spine reversal and rotation require version 34 for static and animated values" do
    effect = { "kind" => "blend", "steps" => 3, "x1" => 0, "x2" => 0, "y1" => 0, "y2" => 0 }
    group = { "id" => "g", "type" => "group", "name" => "Blend", "rotation" => 0, "pageId" => "a", "vectorEffect" => effect }
    sources = %w[first last].map do |id|
      { "id" => id, "type" => "vector", "pageId" => "a", "parentId" => "g",
        "paths" => [ { "closed" => true, "nodes" => [ {}, {} ] } ] }
    end
    file = @book.merge("version" => 34, "objects" => [ group, *sources ])
    { "reverseSpine" => [ true, 1 ], "rotationOffset" => [ -45.5, 361 ] }.each do |field, (good, bad)|
      [ good, bad ].each do |value|
        track = { "path" => [ "vectorEffect", field ], "keys" => [ { "time" => 0, "value" => value } ] }
        [ group.merge("vectorEffect" => effect.merge(field => value)), group.merge("tracks" => [ track ]) ].each do |updated|
          delta = { "objects" => { "put" => [ updated ] } }
          assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup.merge("version" => 33)).apply(delta) }
          if value == good
            assert_equal updated, JSON.parse(DocumentDelta.new(file.deep_dup).apply(delta))["objects"].first
          else
            assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply(delta) }
          end
        end
      end
    end
  end

  test "preset values and keyframes are validated in version 30 deltas" do
    mesh = { "kind" => "surfaceEnvelope", "preset" => "Wave", "intensity" => -75 }
    9.times { |index| mesh["x#{index}"] = mesh["y#{index}"] = 0 }
    group = { "id" => "mesh", "type" => "group", "name" => "Mesh", "pageId" => "a", "rotation" => 0, "vectorEffect" => mesh }
    source = { "id" => "label", "type" => "text", "pageId" => "a", "parentId" => "mesh" }
    file = @book.merge("version" => 30, "objects" => [ group, source ])
    assert_equal file, JSON.parse(DocumentDelta.new(@book.deep_dup).apply(DocumentDelta.between(@book, file)))
    assert Workspace.create!(kind: "personal", name: "Library").server_files.build(name: "Book", content: file.to_json).valid?
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.merge("version" => 29)).validate_references }
    [ mesh.except("preset"), mesh.except("intensity"), mesh.merge("preset" => "Unknown"), mesh.merge("intensity" => 101) ].each do |bad|
      delta = { "objects" => { "put" => [ group.merge("vectorEffect" => bad) ] } }
      assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply(delta) }
    end
    track = { "path" => %w[vectorEffect preset], "keys" => [ { "time" => 0, "value" => "Fish" } ] }
    delta = { "objects" => { "put" => [ group.merge("tracks" => [ track ]) ] } }
    DocumentDelta.new(file.deep_dup).apply(delta)
    track["keys"][0]["value"] = "Invalid"
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply(delta) }
  end

  test "custom envelope grids validate point counts and handle directions in deltas" do
    mesh = { "kind" => "envelope", "rows" => 2, "columns" => 4, "yR0" => -30 }
    8.times { |index| mesh["x#{index}"] = mesh["y#{index}"] = 0 }
    group = { "id" => "mesh", "type" => "group", "name" => "Mesh", "pageId" => "a", "rotation" => 0, "vectorEffect" => mesh }
    source = { "id" => "line", "type" => "vector", "pageId" => "a", "parentId" => "mesh" }
    file = @book.merge("version" => 29, "objects" => [ group, source ])
    assert_equal file, JSON.parse(DocumentDelta.new(@book.deep_dup).apply(DocumentDelta.between(@book, file)))
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.merge("version" => 28)).validate_references }
    [ mesh.except("x7"), mesh.merge("columns" => 1), mesh.merge("rows" => 10), mesh.merge("xL0" => 0),
      mesh.merge("yD7" => 1), mesh.merge("yR0" => "2") ].each do |bad|
      delta = { "objects" => { "put" => [ group.merge("vectorEffect" => bad) ] } }
      assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply(delta) }
    end
  end

  test "surface envelopes accept mixed layers with a shared grid" do
    mesh = { "kind" => "surfaceEnvelope" }
    9.times { |index| mesh["x#{index}"] = mesh["y#{index}"] = 0 }
    group = { "id" => "mesh", "type" => "group", "name" => "Mesh", "pageId" => "a", "rotation" => 0, "vectorEffect" => mesh }
    text = { "id" => "caption", "type" => "text", "pageId" => "a", "parentId" => "mesh" }
    frame = @book["objects"].first.merge("parentId" => "mesh")
    file = @book.merge("version" => 28, "objects" => [ group, text, frame ])
    assert_equal file, JSON.parse(DocumentDelta.new(@book.deep_dup).apply(DocumentDelta.between(@book, file)))
    assert Workspace.create!(kind: "personal", name: "Library").server_files.build(name: "Book", content: file.to_json).valid?
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.merge("version" => 27)).validate_references }
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.merge("objects" => [ group ])).validate_references }
    assert_raises(DocumentDelta::Invalid) do
      DocumentDelta.new(file.deep_dup).apply("objects" => { "put" => [ group.merge("vectorEffect" => mesh.except("x4")) ] })
    end
  end

  test "envelope deltas keep exactly nine coordinate pairs and a vector source" do
    mesh = { "kind" => "envelope" }
    9.times { |index| mesh["x#{index}"] = mesh["y#{index}"] = 0 }
    group = { "id" => "mesh", "type" => "group", "name" => "Mesh", "pageId" => "a", "rotation" => 0, "vectorEffect" => mesh }
    path = { "closed" => false, "nodes" => [ { "p" => { "x" => 0, "y" => 0 } }, { "p" => { "x" => 50, "y" => 50 } } ] }
    source = { "id" => "line", "type" => "vector", "pageId" => "a", "parentId" => "mesh", "paths" => [ path ] }
    file = @book.merge("version" => 27, "objects" => [ group, source ])
    assert_equal file, JSON.parse(DocumentDelta.new(@book.deep_dup).apply(DocumentDelta.between(@book, file)))
    assert Workspace.create!(kind: "personal", name: "Library").server_files.build(name: "Book", content: file.to_json).valid?
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.merge("version" => 26)).validate_references }
    [ mesh.except("x4"), mesh.merge("y9" => 0), mesh.merge("x8" => 1_000_001), mesh.merge("x0" => "1") ].each do |bad|
      delta = { "objects" => { "put" => [ group.merge("vectorEffect" => bad) ] } }
      assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply(delta) }
    end
    delta = { "objects" => { "put" => [ source.merge("type" => "text") ] } }
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply(delta) }
  end

  test "live effects validate the source and parameters across file updates" do
    effect = { "kind" => "repeat", "count" => 3, "x" => -30, "y" => 20 }
    group = { "id" => "copies", "type" => "group", "name" => "Repeat", "pageId" => "a", "rotation" => 0, "vectorEffect" => effect }
    source = { "id" => "source", "type" => "text", "pageId" => "a", "parentId" => "copies" }
    file = @book.merge("version" => 26, "objects" => [ group, source ])
    assert_equal file, JSON.parse(DocumentDelta.new(@book.deep_dup).apply(DocumentDelta.between(@book, file)))
    assert Workspace.create!(kind: "personal", name: "Library").server_files.build(name: "Book", content: file.to_json).valid?
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.merge("version" => 25)).validate_references }
    [ effect.merge("count" => 129), effect.except("x"), { "kind" => "offset", "distance" => 10 } ].each do |bad|
      delta = { "objects" => { "put" => [ group.merge("vectorEffect" => bad) ] } }
      assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply(delta) }
    end
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply("objects" => { "remove" => [ "source" ] }) }
  end

  test "live booleans accept only groups of closed vectors or nested operations" do
    group = { "id" => "cut", "pageId" => "a", "type" => "group", "operation" => "Subtract", "rotation" => 0, "name" => "Cut" }
    paths = [ { "closed" => true, "nodes" => [ { "p" => { "x" => 1, "y" => 2 } } ] } ]
    base = { "id" => "base", "pageId" => "a", "type" => "vector", "parentId" => "cut", "paths" => paths }
    nested = group.merge("id" => "inner", "parentId" => "cut", "operation" => "Union")
    children = %w[one two].map { |id| base.merge("parentId" => "inner", "id" => id) }
    file = @book.merge("version" => 25, "objects" => [ group, base, nested, *children ])
    assert_equal file, JSON.parse(DocumentDelta.new(@book.deep_dup).apply(DocumentDelta.between(@book, file)))
    assert Workspace.create!(kind: "personal", name: "Library").server_files.build(name: "Book", content: file.to_json).valid?
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.merge("version" => 24)).validate_references }
    [ group.merge("operation" => "Invalid"), group.merge("maskId" => "base"), base.merge("type" => "text"),
      base.merge("paths" => [ paths.first.merge("closed" => false) ]), nested.except("operation") ].each do |bad|
      delta = { "objects" => { "put" => [ bad ] } }
      assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply(delta) }
    end
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply("objects" => { "remove" => [ "base" ] }) }
  end

  test "parametric vectors keep their settings across deltas and reject invalid parameters" do
    spec = { "kind" => "star", "sides" => 5, "inner" => 45 }
    item = { "id" => "star", "type" => "vector", "pageId" => "a", "primitive" => spec }
    file = @book.merge("version" => 24, "objects" => [ item ])
    assert_equal file, JSON.parse(DocumentDelta.new(@book.deep_dup).apply(DocumentDelta.between(@book, file)))
    assert Workspace.create!(kind: "personal", name: "Library").server_files.build(name: "Book", content: file.to_json).valid?
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.merge("version" => 23)).validate_references }
    [ { "sides" => 2 }, { "sides" => 5.5 }, { "inner" => 100 }, { "kind" => "unknown" }, { "start" => 1 } ].each do |bad|
      delta = { "objects" => { "put" => [ item.merge("primitive" => spec.merge(bad)) ] } }
      assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply(delta) }
    end
  end

  test "editable corner values survive a delta and reject invalid units" do
    node = { "id" => "a1", "p" => { "x" => 1, "y" => 0 }, "radius" => 12, "smoothing" => 0.45 }
    shape = { "id" => "v", "pageId" => "a", "type" => "vector", "paths" => [ { "nodes" => [ node ] } ] }
    file = @book.merge("version" => 23, "objects" => [ shape ])
    assert_equal file, JSON.parse(DocumentDelta.new(@book.deep_dup).apply(DocumentDelta.between(@book, file)))
    assert Workspace.create!(kind: "personal", name: "Library").server_files.build(name: "Book", content: file.to_json).valid?
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.merge("version" => 22)).validate_references }
    [ { "radius" => -1 }, { "radius" => "1" }, { "smoothing" => 1.1 } ].each do |bad|
      item = shape.merge("paths" => [ { "nodes" => [ node.merge(bad) ] } ])
      delta = { "objects" => { "put" => [ item ] } }
      assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply(delta) }
    end
  end

  test "mask links must reference a direct child in snapshots and deltas" do
    group = @book["objects"].first.merge("type" => "group", "name" => "Mask", "rotation" => 0, "maskId" => "inner", "maskInverted" => true)
    file = @book.merge("version" => 22, "objects" => [ group, @book["objects"].last ])
    assert_equal file, JSON.parse(DocumentDelta.new(@book.deep_dup).apply(DocumentDelta.between(@book, file)))
    assert Workspace.create!(kind: "personal", name: "Library").server_files.build(name: "Book", content: file.to_json).valid?
    [ { "maskId" => "missing" }, { "maskId" => "outer" }, { "maskInverted" => 1 }, { "type" => "frame" } ].each do |bad|
      delta = { "objects" => { "put" => [ group.merge(bad) ] } }
      assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply(delta) }
    end
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.merge("version" => 21)).validate_references }
  end

  test "page guides and frame grids round trip through snapshots and deltas" do
    guide = { "id" => "guide", "axis" => "x", "position" => -30.5 }
    grid = { "id" => "grid", "kind" => "columns", "size" => 8, "visible" => true,
      "count" => 4, "margin" => 20, "gutter" => 10, "color" => "#ee0066" }
    page = @book["pages"].first.merge("guides" => [ guide ])
    frame = @book["objects"].first.merge("grids" => [ grid ])
    file = @book.merge("version" => 21, "pages" => [ page, @book["pages"].last ], "objects" => [ frame, @book["objects"].last ])
    assert_equal file, JSON.parse(DocumentDelta.new(@book.deep_dup).apply(DocumentDelta.between(@book, file)))
    assert_equal @book, JSON.parse(DocumentDelta.new(file.deep_dup).apply(DocumentDelta.between(file, @book)))
    assert Workspace.create!(kind: "personal", name: "Library").server_files.build(name: "Book", content: file.to_json).valid?
    [ guide.merge("axis" => "other"), guide.merge("position" => "20") ].each do |bad|
      delta = { "pages" => { "put" => [ page.merge("guides" => [ bad ]) ] } }
      assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply(delta) }
    end
    [ grid.merge("size" => 0), grid.merge("count" => 257), grid.merge("gutter" => -1), grid.merge("kind" => "unknown") ].each do |bad|
      delta = { "objects" => { "put" => [ frame.merge("grids" => [ bad ]) ] } }
      assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply(delta) }
    end
  end

  test "style libraries switch themes in deltas and reject broken bindings" do
    accent = { "id" => "accent", "kind" => "color", "name" => "Accent", "light" => "#ffaa00", "dark" => "#ffeeaa" }
    library = { "theme" => "light", "entries" => [ accent ] }
    link = { "styleId" => "accent", "path" => [ "color" ] }
    outer = @book["objects"].first.merge("links" => [ link ], "color" => accent["light"])
    file = @book.merge("version" => 20, "library" => library, "objects" => [ outer, @book["objects"].last ])
    assert_equal file, JSON.parse(DocumentDelta.new(@book.deep_dup).apply(DocumentDelta.between(@book, file)))
    assert_equal @book, JSON.parse(DocumentDelta.new(file.deep_dup).apply(DocumentDelta.between(file, @book)))
    files = Workspace.create!(kind: "personal", name: "Library").server_files
    assert files.build(name: "Book", content: file.to_json).valid?
    delta = { "library" => library.merge("theme" => "dark"), "objects" => { "put" => [ outer.merge("color" => accent["dark"]) ] } }
    assert_equal delta, DocumentDelta.between(file, DocumentDelta.new(file.deep_dup).apply(delta))
    [ nil, library.merge("theme" => "other"), library.merge("entries" => []), library.merge("entries" => [ accent, accent ]),
      library.merge("entries" => [ accent.merge("dark" => 5) ]) ].each do |bad|
      assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply("library" => bad) }
      assert_not files.build(name: "Bad library", content: file.merge("library" => bad).to_json).valid?
    end
    [ [ link, link ], [ link.merge("path" => [ "width" ]) ], [ link.merge("styleId" => "missing") ] ].each do |bad|
      delta = { "objects" => { "put" => [ outer.merge("links" => bad) ] } }
      assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply(delta) }
    end
  end

  test "auto layout and sizing are validated on both snapshots and deltas" do
    layout = { "direction" => "vertical", "alignX" => 0.5, "alignY" => 1,
      "gap" => 8, "left" => 12, "right" => 8, "top" => 10, "bottom" => 20 }
    parent = @book["objects"].first.merge("layout" => layout, "sizing" => { "x" => "fixed", "y" => "hug" })
    child = @book["objects"].last.merge("sizing" => { "x" => "fill", "y" => "fixed" })
    file = @book.merge("version" => 19, "objects" => [ parent, child ])
    assert_equal file, JSON.parse(DocumentDelta.new(@book.deep_dup).apply(DocumentDelta.between(@book, file)))
    files = Workspace.create!(kind: "personal", name: "Library").server_files
    assert files.build(name: "Book", content: file.to_json).valid?
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply("version" => 18) }
    [ parent.merge("layout" => nil), parent.merge("layout" => layout.merge("gap" => -1)),
      parent.merge("layout" => layout.merge("alignX" => 2)), parent.merge("layout" => layout.except("left")),
      child.merge("layout" => layout, "type" => "vector"), child.merge("sizing" => { "x" => "bad", "y" => "fill" }) ].each do |bad|
      delta = { "objects" => { "put" => [ bad ] } }
      assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply(delta) }
      invalid = file.merge("objects" => file["objects"].map { |item| item["id"] == bad["id"] ? bad : item })
      assert_not files.build(name: "Invalid", content: invalid.to_json).valid?
    end
  end

  test "constraints survive frame deltas and require a supported mode on each axis" do
    child = @book["objects"].last.merge("constraints" => { "x" => "stretch", "y" => "end" })
    file = @book.merge("version" => 18, "objects" => [ @book["objects"].first, child ])
    assert_equal file, JSON.parse(DocumentDelta.new(@book.deep_dup).apply(DocumentDelta.between(@book, file)))
    assert Workspace.create!(kind: "personal", name: "Library").server_files.build(name: "Book", content: file.to_json).valid?
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply("version" => 17) }
    [ nil, {}, { "x" => "end" }, { "x" => "start", "y" => "unsupported" } ].each do |bad|
      delta = { "objects" => { "put" => [ child.merge("constraints" => bad) ] } }
      assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply(delta) }
    end
  end

  test "component references span pages and transition through deltas without changing page order" do
    source = { "id" => "original", "type" => "group", "name" => "Badge", "pageId" => "a", "rotation" => 0, "component" => true }
    instance = source.except("component").merge("id" => "copy", "pageId" => "b", "instanceOf" => "original",
      "center" => { "x" => -10, "y" => 30 }, "width" => 40, "height" => 10)
    child = @book["objects"].first.merge("parentId" => source["id"])
    file = @book.merge("version" => 14, "objects" => [ source, child, instance ])
    delta = DocumentDelta.between(@book, file)
    assert_nil delta["pages"]
    assert_equal file, JSON.parse(DocumentDelta.new(@book.deep_dup).apply(delta))
    assert_equal @book, JSON.parse(DocumentDelta.new(file.deep_dup).apply(DocumentDelta.between(file, @book)))
    assert Workspace.create!(kind: "personal", name: "Library").server_files.build(name: "Book", content: file.to_json).valid?
    [ { "instanceOf" => "outer" }, { "component" => true }, { "width" => 0 }, { "parentId" => "outer", "pageId" => "a" } ].each do |bad|
      assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply("objects" => { "put" => [ instance.merge(bad) ] }) }
    end
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply("version" => 13) }
  end

  test "overrides are scoped to component children, retain assets and round trip as instance deltas" do
    group = { "type" => "group", "pageId" => "a", "rotation" => 0, "name" => "Logo" }
    source = group.merge("id" => "master", "component" => true)
    path = { "id" => "path", "type" => "vector", "fill" => true, "parentId" => "master", "pageId" => "a" }
    image = path.merge("id" => "photo", "type" => "image", "assetId" => "a1")
    text = path.merge("id" => "caption", "type" => "text")
    instance = group.merge("id" => "copy", "instanceOf" => "master", "pageId" => "b",
      "center" => { "x" => 4, "y" => 8 }, "width" => 80, "height" => 40)
    file = @book.merge("version" => 14, "objects" => [ instance, source, path, text, image, *@book["objects"] ],
      "assets" => [ { "id" => "a1", "data" => "YWJj" }, { "id" => "a2", "data" => "ZGVm" } ])
    change = { "target" => "photo", "path" => [ "assetId" ], "value" => "a2" }
    updated = instance.merge("overrides" => [ change, { "target" => "caption", "path" => [ "text" ], "value" => "New" },
      { "target" => "path", "path" => %w[layer fill color], "value" => "#e20c70" } ])
    delta = { "version" => 15, "objects" => { "put" => [ updated ] } }
    result = DocumentDelta.new(file.deep_dup).apply(delta)
    assert_equal delta, DocumentDelta.between(file, result)
    assert_equal file, JSON.parse(DocumentDelta.new(result).apply(DocumentDelta.between(result, file)))
    assert Workspace.create!(kind: "personal", name: "Team").server_files.build(name: "Book", content: result).valid?
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(result).apply("assets" => { "remove" => [ "a2" ] }) }
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(result).apply("version" => 14) }
    [ [ change, change ], [ change.merge("target" => "outer") ], [ change.merge("value" => "missing") ],
      [ change.merge("path" => [ "type" ]) ], [ change.merge("target" => "caption") ] ].each do |bad|
      assert_raises(DocumentDelta::Invalid) do
        DocumentDelta.new(result).apply("objects" => { "put" => [ instance.merge("overrides" => bad) ] })
      end
    end
  end

  test "nested components and swaps validate across pages, regardless of paint order" do
    group = { "type" => "group", "pageId" => "a", "rotation" => 0, "name" => "Icon" }
    source = group.merge("id" => "source", "component" => true)
    alternative = source.merge("id" => "alternative")
    parent = source.merge("id" => "parent")
    slot = group.merge("id" => "slot", "parentId" => "parent", "instanceOf" => "source",
      "center" => { "x" => 0, "y" => 0 }, "width" => 40, "height" => 40)
    swap = { "target" => "slot", "path" => [ "instanceOf" ], "value" => "alternative" }
    instance = slot.except("parentId").merge("id" => "copy", "pageId" => "b", "instanceOf" => "parent", "overrides" => [ swap ])
    file = @book.merge("version" => 16, "objects" => [ instance, parent, slot, source,
      { "id" => "p", "type" => "vector", "pageId" => "a", "parentId" => "source" }, alternative,
      { "id" => "q", "type" => "vector", "pageId" => "a", "parentId" => "alternative" } ])
    delta = DocumentDelta.between(@book, file)
    assert_equal file, JSON.parse(DocumentDelta.new(@book.deep_dup).apply(delta))
    assert Workspace.create!(kind: "personal", name: "Library").server_files.build(name: "Book", content: file.to_json).valid?
    wrapper = source.merge("id" => "wrapper")
    child = slot.merge("id" => "button", "parentId" => "wrapper", "instanceOf" => "parent")
    deep = swap.merge("target" => "button", "path" => %w[instanceOf slot])
    placed = instance.merge("instanceOf" => "wrapper", "overrides" => [ deep ])
    nested = file.merge("objects" => [ placed, wrapper, child, *file["objects"].drop(1) ])
    assert_equal nested, JSON.parse(DocumentDelta.new(file.deep_dup).apply(DocumentDelta.between(file, nested)))
    [ deep.merge("value" => "wrapper"), deep.merge("path" => %w[instanceOf missing]) ].each do |bad|
      assert_raises(DocumentDelta::Invalid) do
        DocumentDelta.new(nested.deep_dup).apply("objects" => { "put" => [ placed.merge("overrides" => [ bad ]) ] })
      end
    end
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply("version" => 15) }
    [ slot.merge("instanceOf" => "parent"), instance.merge("overrides" => [ swap.merge("value" => "parent") ]),
      instance.merge("overrides" => [ swap.merge("value" => "missing") ]),
      slot.merge("id" => "loop", "parentId" => "alternative", "instanceOf" => "parent") ].each do |invalid|
      assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply("objects" => { "put" => [ invalid ] }) }
    end
  end

  test "variant metadata and instance state survive deltas, with a unique combination per set" do
    property = { "id" => "state", "name" => "State", "value" => "Default" }
    variant = { "setId" => "buttons", "name" => "Button", "properties" => [ property ] }
    first = { "id" => "first", "pageId" => "a", "type" => "group", "rotation" => 0, "component" => true, "variant" => variant, "name" => "A" }
    hover = first.merge("id" => "hover", "variant" => variant.merge("properties" => [ property.merge("value" => "Hover") ]))
    instance = first.except("component", "variant").merge("id" => "copy", "instanceOf" => "first", "pageId" => "b",
      "width" => 80, "height" => 32, "center" => { "x" => 14, "y" => 40 })
    file = @book.merge("version" => 17, "objects" => [ first, @book["objects"].first.merge("parentId" => "first"),
      hover, @book["objects"].last.merge("parentId" => "hover"), instance ])
    assert_equal file, JSON.parse(DocumentDelta.new(@book.deep_dup).apply(DocumentDelta.between(@book, file)))
    assert Workspace.create!(kind: "personal", name: "Library").server_files.build(name: "Book", content: file.to_json).valid?
    delta = { "objects" => { "put" => [ instance.merge("instanceOf" => "hover") ] } }
    assert_equal delta, DocumentDelta.between(file, DocumentDelta.new(file.deep_dup).apply(delta))
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply("version" => 16) }
    [ hover.merge("variant" => variant), instance.merge("variant" => variant), first.merge("variant" => nil),
      first.merge("variant" => variant.merge("properties" => [])), first.merge("variant" => variant.merge("name" => "Other")) ].each do |bad|
      assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(file.deep_dup).apply("objects" => { "put" => [ bad ] }) }
    end
  end

  test "page changes round trip through snapshots, deltas and restoration" do
    file = Workspace.create!(kind: "personal", name: "Studio").server_files.build
    file.snapshots.write!(name: "Book", content: @base.to_json)
    change = DocumentDelta.between(@base.to_json, @book.to_json)
    file.snapshots.apply_delta!(change)
    assert_equal @book, JSON.parse(file.snapshots.read)
    assert_equal change, file.snapshots.changes_since(0)
    file.snapshots.apply_delta!("pages" => { "order" => %w[b a] })
    assert_equal({ "pages" => { "order" => %w[b a] } }, file.snapshots.changes_since(1))
    file.snapshots.restore!(file.versions.find_by!(number: 0))
    assert_equal @base, JSON.parse(DocumentDelta.new(@book).apply(file.snapshots.changes_since(1)))
  end

  test "shared layer flags and names use object deltas and reject malformed changes" do
    item = { "id" => "curve", "type" => "vector", "pageId" => "a", "layerName" => "Mark", "locked" => true }
    before = @book.to_json
    after = DocumentDelta.new(before).apply("objects" => { "put" => [ item ] })
    assert_equal({ "objects" => { "put" => [ item ] } }, DocumentDelta.between(before, after))
    [ { "hidden" => 1 }, { "layerName" => " " }, { "locked" => "yes" } ].each do |invalid|
      assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(before).apply("objects" => { "put" => [ item.merge(invalid) ] }) }
    end
  end

  test "group deltas preserve child IDs and enforce page ownership" do
    group = { "id" => "group", "type" => "group", "name" => "Card", "pageId" => "a", "rotation" => 0 }
    inner = @book["objects"].last.merge("parentId" => "group")
    delta = { "objects" => { "put" => [ group, inner ], "order" => %w[outer group inner] } }
    before = @book.to_json
    after = DocumentDelta.new(before).apply(delta)
    assert_equal JSON.parse(after), JSON.parse(DocumentDelta.new(before).apply(DocumentDelta.between(before, after)))
    assert_equal @book, JSON.parse(DocumentDelta.new(after).apply(DocumentDelta.between(after, before)))
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(after).apply("objects" => { "put" => [ group.merge("pageId" => "b") ] }) }
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(after).apply("objects" => { "put" => [ group.merge("parentId" => "inner") ] }) }
  end

  test "invalid page trees fail on full saves and incremental updates" do
    file = Workspace.create!(kind: "personal", name: "Studio").server_files.build(name: "Book")
    bad = @book["objects"].last.merge("pageId" => "b")
    file.content = @book.merge("objects" => [ @book["objects"].first, bad ]).to_json
    assert_not file.valid?
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(@book.deep_dup).apply("objects" => { "put" => [ bad ] }) }
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(@book.deep_dup).apply("pages" => { "remove" => %w[a b] }) }
    broken = @book["pages"].last.merge("timeline" => { "fps" => 0 })
    assert_raises(DocumentDelta::Invalid) { DocumentDelta.new(@book.deep_dup).apply("pages" => { "put" => [ broken ] }) }
  end
end
