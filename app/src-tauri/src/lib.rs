use tauri::{WebviewUrl, WebviewWindowBuilder};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      // Built here, not in tauri.conf.json, because only the builder can take a
      // download handler. Without one the webview drops the STL download silently.
      // `true` = allow; wry's default target is ~/Downloads/<name>, "(1)" on clash.
      WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
        .title("Relief")
        .inner_size(1200.0, 800.0)
        .min_inner_size(375.0, 600.0)
        .on_download(|_, _| true)
        .build()?;
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
