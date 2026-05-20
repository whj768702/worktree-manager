mod git;
mod storage;
mod system;

use git::{WorktreeInfo};
use storage::{RepositoryConfig, WorktreeMeta};
use std::collections::HashMap;
use std::path::Path;

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct WorktreeFullInfo {
    pub info: WorktreeInfo,
    pub status: String,
    pub notes: String,
    pub tags: Vec<String>,
}

#[tauri::command]
fn get_repositories() -> Result<Vec<RepositoryConfig>, String> {
    let config = storage::read_config()?;
    Ok(config.repositories)
}

#[tauri::command]
fn add_repository(path: String, name: String) -> Result<Vec<RepositoryConfig>, String> {
    let mut config = storage::read_config()?;
    
    // Check if repository already added
    if config.repositories.iter().any(|r| r.path == path) {
        return Err("该 Git 仓库已被添加！".to_string());
    }

    // Verify it is a valid Git directory (has .git or is bare)
    let path_obj = Path::new(&path);
    if !path_obj.exists() {
        return Err("指定的路径不存在！".to_string());
    }
    if !path_obj.join(".git").exists() && !path_obj.join("HEAD").exists() {
        return Err("指定的路径不是一个有效的 Git 仓库！".to_string());
    }

    config.repositories.push(RepositoryConfig { path, name });
    storage::write_config(&config)?;
    Ok(config.repositories)
}

#[tauri::command]
fn remove_repository(path: String) -> Result<Vec<RepositoryConfig>, String> {
    let mut config = storage::read_config()?;
    config.repositories.retain(|r| r.path != path);
    storage::write_config(&config)?;
    Ok(config.repositories)
}

#[tauri::command]
fn scan_repositories(parent_path: String) -> Result<Vec<RepositoryConfig>, String> {
    let parent = Path::new(&parent_path);
    if !parent.exists() {
        return Err("指定的扫描路径不存在！".to_string());
    }
    if !parent.is_dir() {
        return Err("指定的扫描路径不是一个有效的文件夹！".to_string());
    }

    let mut discovered = Vec::new();
    
    // Level 1 scan - 使用 ? 操作符以更快地传播错误
    let entries = std::fs::read_dir(parent)
        .map_err(|e| format!("无法读取目录 {}: {}", parent_path, e))?;
    
    for entry in entries.filter_map(Result::ok) {
        let path = entry.path();
        if path.is_dir() {
            // 如果它包含 .git 目录，则是一个 git 仓库
            if path.join(".git").exists() {
                let name = path.file_name()
                    .and_then(|n| n.to_str())
                    .unwrap_or("unknown")
                    .to_string();
                discovered.push(RepositoryConfig {
                    path: path.to_string_lossy().to_string(),
                    name,
                });
            } else {
                // Level 2 scan
                if let Ok(sub_entries) = std::fs::read_dir(&path) {
                    for sub_entry in sub_entries.filter_map(Result::ok) {
                        let sub_path = sub_entry.path();
                        if sub_path.is_dir() && sub_path.join(".git").exists() {
                            let name = sub_path.file_name()
                                .and_then(|n| n.to_str())
                                .unwrap_or("unknown")
                                .to_string();
                            discovered.push(RepositoryConfig {
                                path: sub_path.to_string_lossy().to_string(),
                                name,
                            });
                        }
                    }
                }
            }
        }
    }

    Ok(discovered)
}

#[tauri::command]
fn get_worktree_list(repo_path: String) -> Result<Vec<WorktreeFullInfo>, String> {
    let info_list = git::list_worktrees(&repo_path)?;
    let config = storage::read_config()?;
    
    // Find the metadata map for this repo
    let empty_map = HashMap::new();
    let repo_meta = config.worktree_metadata.get(&repo_path).unwrap_or(&empty_map);

    let full_info: Vec<WorktreeFullInfo> = info_list.into_iter().map(|info| {
        let meta = repo_meta.get(&info.path);
        
        let status = meta.map(|m| m.status.clone()).unwrap_or_else(|| "开发中".to_string());
        let notes = meta.map(|m| m.notes.clone()).unwrap_or_default();
        let tags = meta.map(|m| m.tags.clone()).unwrap_or_default();

        WorktreeFullInfo {
            info,
            status,
            notes,
            tags,
        }
    }).collect();

    Ok(full_info)
}

#[tauri::command]
fn save_worktree_meta(
    repo_path: String,
    wt_path: String,
    status: String,
    notes: String,
    tags: Vec<String>,
) -> Result<(), String> {
    let mut config = storage::read_config()?;
    
    let repo_map = config.worktree_metadata.entry(repo_path).or_insert_with(HashMap::new);
    let meta = repo_map.entry(wt_path).or_insert_with(WorktreeMeta::default);
    
    meta.status = status;
    meta.notes = notes;
    meta.tags = tags;

    storage::write_config(&config)?;
    Ok(())
}

#[tauri::command]
fn create_worktree(
    repo_path: String,
    wt_path: String,
    branch: String,
    is_new: bool,
    base_branch: Option<String>,
) -> Result<(), String> {
    git::add_worktree(&repo_path, &wt_path, &branch, is_new, base_branch.as_deref())
}

#[tauri::command]
fn delete_worktree(repo_path: String, wt_path: String, force: bool) -> Result<(), String> {
    git::remove_worktree(&repo_path, &wt_path, force)
}

#[tauri::command]
fn lock_worktree(repo_path: String, wt_path: String, reason: String) -> Result<(), String> {
    git::lock_worktree(&repo_path, &wt_path, &reason)
}

#[tauri::command]
fn unlock_worktree(repo_path: String, wt_path: String) -> Result<(), String> {
    git::unlock_worktree(&repo_path, &wt_path)
}

#[tauri::command]
fn prune_worktrees(repo_path: String) -> Result<(), String> {
    git::prune_worktrees(&repo_path)
}

#[tauri::command]
fn get_repo_branches(repo_path: String) -> Result<Vec<String>, String> {
    git::get_branches(&repo_path)
}

#[tauri::command]
fn open_wt(path: String, tool: String) -> Result<(), String> {
    match tool.as_str() {
        "finder" => system::open_in_finder(&path),
        "terminal" => system::open_in_terminal(&path),
        "vscode" => system::open_in_vscode(&path),
        "cursor" => system::open_in_cursor(&path),
        _ => Err(format!("不支持的打开工具: {}", tool)),
    }
}

#[tauri::command]
fn get_default_editor() -> Result<Option<String>, String> {
    let config = storage::read_config()?;
    Ok(config.default_editor)
}

#[tauri::command]
fn set_default_editor(editor: String) -> Result<(), String> {
    let mut config = storage::read_config()?;
    config.default_editor = Some(editor);
    storage::write_config(&config)?;
    Ok(())
}

#[tauri::command]
fn get_home_dir() -> Result<String, String> {
    Ok(std::env::var("HOME").unwrap_or_else(|_| "/Users/yiche".to_string()))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            get_repositories,
            add_repository,
            remove_repository,
            scan_repositories,
            get_worktree_list,
            save_worktree_meta,
            create_worktree,
            delete_worktree,
            lock_worktree,
            unlock_worktree,
            prune_worktrees,
            get_repo_branches,
            open_wt,
            get_default_editor,
            set_default_editor,
            get_home_dir
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
