
Mime::Type.register "application/wasm", :wasm unless Mime::Type.lookup_by_extension(:wasm)
