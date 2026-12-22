class EditorController < ApplicationController
  def show
    return if cookies.encrypted[:magenta_workspace].present?

    cookies.permanent.encrypted[:magenta_workspace] = {
      value: SecureRandom.hex(32), httponly: true, same_site: :lax, secure: request.ssl?
    }
  end
end
