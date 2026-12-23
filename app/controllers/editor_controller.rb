class EditorController < ApplicationController
  def show
    if @workspace
      @files_url = request.path_parameters[:guest] ? guest_server_files_path : server_files_path
    end
    legacy = cookies.encrypted[:magenta_workspace].present?
    @legacy_guest = @account && @settings.guest_access && @settings.guest_storage_for?(legacy: legacy) &&
      (legacy || cookies.encrypted[:magenta_guest].present?)
  end
end
