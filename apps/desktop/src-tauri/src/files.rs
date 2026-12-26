use std::{
    fs::{self, File},
    io::{BufWriter, Write},
    path::{Component, Path, PathBuf},
    sync::Mutex,
};

use tauri::{
    ipc::{InvokeBody, Request, Response},
    AppHandle, State,
};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

use crate::{text, Result};

/// Where photographs and videos are kept.
pub struct Folder(pub PathBuf);

impl Folder {
    /// Only plain names below the folder, so that a path can never lead out of it.
    fn resolve(&self, path: &str) -> Result<PathBuf> {
        let is_plain = !path.is_empty()
            && !path.contains(':')
            && Path::new(path)
                .components()
                .all(|part| matches!(part, Component::Normal(_)));
        if is_plain {
            Ok(self.0.join(path))
        } else {
            Err(format!("Not a file of the archive: {path}"))
        }
    }

    /// Written next to its place first, so that a crash never leaves half a photograph.
    fn place(&self, path: &str, write: impl FnOnce(&Path) -> std::io::Result<()>) -> Result<()> {
        let target = self.resolve(path)?;
        let part = self.resolve(&format!("{path}.part"))?;
        if let Some(parent) = target.parent() {
            fs::create_dir_all(parent).map_err(text)?;
        }
        write(&part)
            .and_then(|()| fs::rename(&part, &target))
            .map_err(text)
    }
}

fn bytes<'a>(request: &'a Request<'_>) -> Result<&'a [u8]> {
    match request.body() {
        InvokeBody::Raw(data) => Ok(data),
        InvokeBody::Json(_) => Err("Expected bytes.".into()),
    }
}

#[tauri::command]
pub fn files_folder(folder: State<'_, Folder>) -> String {
    folder.0.to_string_lossy().into_owned()
}

#[tauri::command(async)]
pub fn file_read(folder: State<'_, Folder>, path: String) -> Result<Response> {
    fs::read(folder.resolve(&path)?)
        .map(Response::new)
        .map_err(text)
}

#[tauri::command(async)]
pub fn file_write(folder: State<'_, Folder>, request: Request<'_>) -> Result<()> {
    let path = request
        .headers()
        .get("path")
        .and_then(|path| path.to_str().ok())
        .ok_or("Missing path.")?;
    let data = bytes(&request)?;
    folder.place(path, |part| {
        let mut file = File::create(part)?;
        file.write_all(data)?;
        file.sync_all()
    })
}

#[tauri::command(async)]
pub fn file_copy(folder: State<'_, Folder>, from: String, to: String) -> Result<()> {
    let from = folder.resolve(&from)?;
    folder.place(&to, |part| fs::copy(from, part).map(|_| ()))
}

#[tauri::command(async)]
pub fn file_remove(folder: State<'_, Folder>, path: String) -> Result<()> {
    let path = folder.resolve(&path)?;
    match fs::remove_file(&path) {
        Err(error) if error.kind() != std::io::ErrorKind::NotFound => return Err(text(error)),
        _ => {}
    }
    // The memory's own folder, but only once it is empty.
    if let Some(parent) = path.parent().filter(|parent| *parent != folder.0) {
        let _ = fs::remove_dir(parent);
    }
    Ok(())
}

#[tauri::command(async)]
pub fn file_open(app: AppHandle, folder: State<'_, Folder>, path: String) -> Result<()> {
    let path = folder.resolve(&path)?;
    // The name comes from a synced record, so never start anything but a picture or video.
    const SHOWN: [&str; 9] = [
        "jpg", "jpeg", "png", "webp", "gif", "avif", "mp4", "mov", "webm",
    ];
    let extension = path.extension().and_then(|value| value.to_str());
    if !extension.is_some_and(|value| SHOWN.contains(&value)) || !path.is_file() {
        return Err("This file can’t be opened.".into());
    }
    app.opener()
        .open_path(path.to_string_lossy(), None::<&str>)
        .map_err(text)
}

struct Writing {
    file: BufWriter<File>,
    part: PathBuf,
    target: PathBuf,
}

/// The backup being written. The person chooses its place, never the window.
#[derive(Default)]
pub struct Backup(Mutex<Option<Writing>>);

#[tauri::command(async)]
pub fn backup_create(app: AppHandle, backup: State<'_, Backup>, name: String) -> Result<bool> {
    let chosen = app
        .dialog()
        .file()
        .set_file_name(name)
        .add_filter("ZIP file", &["zip"])
        .blocking_save_file();
    let Some(chosen) = chosen else {
        return Ok(false);
    };
    let target = chosen.into_path().map_err(text)?;
    // An older backup of this name is replaced only by a complete new one.
    let part = target.with_extension("zip.part");
    let file = BufWriter::new(File::create(&part).map_err(text)?);
    *backup.0.lock().map_err(text)? = Some(Writing { file, part, target });
    Ok(true)
}

#[tauri::command(async)]
pub fn backup_write(backup: State<'_, Backup>, request: Request<'_>) -> Result<()> {
    let mut backup = backup.0.lock().map_err(text)?;
    let writing = backup.as_mut().ok_or("No backup was started.")?;
    writing.file.write_all(bytes(&request)?).map_err(text)
}

#[tauri::command(async)]
pub fn backup_close(backup: State<'_, Backup>, keep: bool) -> Result<()> {
    let Some(writing) = backup.0.lock().map_err(text)?.take() else {
        return Ok(());
    };
    let Writing { file, part, target } = writing;
    if !keep {
        drop(file);
        return fs::remove_file(part).map_err(text);
    }
    let file = file.into_inner().map_err(text)?;
    file.sync_all().map_err(text)?;
    drop(file);
    fs::rename(part, target).map_err(text)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn paths_stay_inside_the_folder() {
        let folder = Folder(PathBuf::from("root"));
        assert!(folder.resolve("memory/file.jpg").is_ok());
        for path in [
            "",
            "../secret",
            "memory/../../secret",
            "/etc/passwd",
            "C:\\Windows\\win.ini",
            "C:file",
            "file.jpg:stream",
        ] {
            assert!(folder.resolve(path).is_err(), "{path}");
        }
    }

    #[test]
    fn files_are_placed_whole() {
        let root = std::env::temp_dir().join(format!("lifeline-test-{}", std::process::id()));
        let folder = Folder(root.clone());
        folder
            .place("memory/file.jpg", |part| fs::write(part, b"photo"))
            .unwrap();
        assert_eq!(fs::read(root.join("memory/file.jpg")).unwrap(), b"photo");
        assert!(!root.join("memory/file.jpg.part").exists());
        fs::remove_dir_all(root).unwrap();
    }
}
