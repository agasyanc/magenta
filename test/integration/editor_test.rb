require "test_helper"

class EditorTest < ActionDispatch::IntegrationTest
  test "serves the editor with local CanvasKit and JavaScript assets" do
    get root_path
    assert_response :success
    assert_select "canvas[data-wasm]", 1
    assert_select "script[type=module][src]", 1
    assert_select 'link[rel=stylesheet][href*="palka"]', 1
    assert_select "button#files", 1
    assert_select "template#server-content form", 1
    assert_select "#tools button[data-tool]", 8
    assert_select "button[data-tool=frame]", 1
    assert_select "#frame-panel[hidden]", 1
    assert_select "button[data-tool=text]", 1
    assert_select "#text-panel[hidden]", 1
    assert_select "#text-panel select[name=sizing] option", 3
    assert_select "#text-input", 1
    assert_equal 4, css_select("canvas").first["data-fonts"].split.length
    get css_select("canvas").first["data-wasm"]
    assert_response :success
    assert_equal "application/wasm", response.media_type
  end
end
