require "test_helper"

class EditorTest < ActionDispatch::IntegrationTest
  test "serves the editor with local CanvasKit and JavaScript assets" do
    get root_path
    assert_response :success
    assert_select "canvas[data-wasm]", 1
    assert_select "canvas[data-package-worker]", 1
    worker = css_select("canvas").first["data-package-worker"]
    assert_select "script[type=module][src]", 1
    assert_select 'link[rel=stylesheet][href*="palka"]', 1
    assert_select "button#files", 1
    assert_select 'button#file-state[aria-live="polite"]', 1
    assert_select "template#server-content form", 1
    assert_select "#tools button[data-tool]", 14
    assert_select "button[data-tool=width]", 1
    assert_select "button[data-tool=knife]", 1
    assert_select "button[data-tool=frame]", 1
    assert_select "#frame-panel[hidden]", 1
    assert_select "button[data-tool=text]", 1
    assert_select "#text-panel[hidden]", 1
    assert_select "#text-panel select[name=sizing] option", 3
    assert_select "#text-input", 1
    assert_select "#text-panel input[name=weight]", 1
    assert_select "#text-panel input[name=fontWidth]", 1
    assert_select "#text-panel input[name=opticalSize]", 1
    fonts = css_select("canvas").first["data-fonts"].split
    assert_equal 8, fonts.uniq.length
    assert_equal 4, fonts.count { |path| path.include?("-Variable") }
    get css_select("canvas").first["data-wasm"]
    assert_response :success
    assert_equal "application/wasm", response.media_type
    get worker
    assert_response :success
    assert_includes %w[application/javascript text/javascript], response.media_type
    fonts.each do |path|
      get path
      assert_response :success
      assert_equal "font/ttf", response.media_type
    end
  end
end
