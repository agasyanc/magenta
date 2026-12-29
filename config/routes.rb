Rails.application.routes.draw do
  # Define your application routes per the DSL in https://guides.rubyonrails.org/routing.html

  # Reveal health status on /up that returns 200 if the app boots with no exceptions, otherwise 500.
  # Can be used by load balancers and uptime monitors to verify that the app is live.
  get "up" => "rails/health#show", as: :rails_health_check

  # Render dynamic PWA files from app/views/pwa/* (remember to link manifest in application.html.erb)
  # get "manifest" => "rails/pwa#manifest", as: :pwa_manifest
  # get "service-worker" => "rails/pwa#service_worker", as: :pwa_service_worker

  # Defines the root path route ("/")
  devise_for :users, skip: :all
  root "editor#show"
  get "admin", to: "admin#show"
  scope "admin", controller: :admin, defaults: { format: :json } do
    get "state", action: :state
    get "storage", action: :storage
    post "storage/retention/preview", action: :retention_preview
    post "storage/retention", action: :retention
    get "storage/migration", action: :migration_status
    post "storage/migration", action: :migration
    get "storage/:id/:section", action: :storage_details
    post "users", action: :create_user
    patch "users/:id", action: :update_user
    patch "settings", action: :settings
    post "backups", action: :backup
    post "backups/:id/download", action: :download
    delete "backups/:id", action: :remove_backup
  end
  get "setup", to: "setup#show"
  post "setup/unlock", to: "setup#unlock"
  post "setup", to: "setup#create"
  resource :account, only: :show, defaults: { format: :json } do
    %i[register login logout recover reset codes claim enable_team verify send_verification admin_reset].each do |action|
      post action
    end
    resources :sessions, controller: "login_sessions", only: %i[index destroy], id: /[0-9]+|others/ do
      get :current, on: :collection
    end
    resources :teams, only: %i[index show create update destroy] do
      post :accept, on: :collection
      member do
        post :invite
        delete :revoke
        patch :member_role
        delete :remove_member
        post :transfer
        get :access
        patch :permissions
      end
    end
    get :pending
    post :approve
    resources :invitations, only: %i[index create destroy]
  end
  get "guest", to: "editor#show", defaults: { guest: true }
  get "server_files/recent", to: "recent_documents#index", defaults: { format: :json }
  concern :documents do
    get "style_libraries", to: "style_libraries#index", defaults: { format: :json }
    get "style_libraries/:id", to: "style_libraries#show", defaults: { format: :json }
    get "style_libraries/:id/versions", to: "style_libraries#versions", defaults: { format: :json }
    get "style_libraries/:id/versions/:number", to: "style_libraries#show",
      constraints: { number: /[1-9][0-9]{0,17}/ }, defaults: { format: :json }
    post "server_files/:server_file_id/style_library", to: "style_libraries#create", defaults: { format: :json }
    resources :server_files, except: %i[new edit], defaults: { format: :json } do
      collection do
        get :library
        delete :empty_trash
        resources :projects, except: %i[new edit index show]
      end
      patch :organize, on: :member
      get :preview, on: :member
      post :recent, on: :member, to: "recent_documents#create"
      delete :recent, on: :member, to: "recent_documents#destroy"
      resources :discussions, only: %i[index create update] do
        post :reply, on: :member
      end
      resources :versions, controller: "server_file_versions", only: %i[index show update], id: /[0-9]+/ do
        post :restore, on: :member
      end
    end
  end
  concerns :documents
  scope "teams/:team_id", as: :team do
    concerns :documents
  end
  scope :guest, as: :guest, defaults: { guest: true } do
    concerns :documents
  end
end
