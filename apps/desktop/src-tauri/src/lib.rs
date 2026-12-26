//! The few things the window cannot do by itself: SQLite, private files, and
//! writing a backup. What they are used for is decided in TypeScript.

mod database;
mod files;

use std::{fs, path::PathBuf, sync::Mutex};

use tauri::Manager;

/// Errors reach the window as text.
type Result<T> = std::result::Result<T, String>;

fn text(error: impl std::fmt::Display) -> String {
    error.to_string()
}

/// Tests set this, so that they never touch a real archive.
const DATA_FOLDER: &str = "LIFELINE_DATA_DIR";

pub fn run() {
    tauri::Builder::default()
        // Two windows on one archive would sync everything twice.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let folder = match std::env::var_os(DATA_FOLDER) {
                Some(folder) => PathBuf::from(folder),
                None => app.path().app_data_dir()?,
            };
            let files = folder.join("files");
            fs::create_dir_all(&files)?;
            // The window may show files from here, and from nowhere else.
            app.asset_protocol_scope().allow_directory(&files, true)?;
            app.manage(database::Database(Mutex::new(database::open(
                &folder.join("lifeline.db"),
            )?)));
            app.manage(files::Folder(files));
            app.manage(files::Backup::default());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            database::db_select,
            database::db_batch,
            files::files_folder,
            files::file_read,
            files::file_write,
            files::file_copy,
            files::file_remove,
            files::file_open,
            files::backup_create,
            files::backup_write,
            files::backup_close,
        ])
        .run(tauri::generate_context!())
        .expect("Lifeline could not start");
}
