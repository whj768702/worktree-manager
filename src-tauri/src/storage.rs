use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct WorktreeMeta {
    pub status: String,     // "开发中", "测试中", "已完成", "已上线", etc.
    pub notes: String,      // 备注信息
    pub tags: Vec<String>,  // 标签
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct RepositoryConfig {
    pub path: String,
    pub name: String,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct AppConfig {
    pub repositories: Vec<RepositoryConfig>,
    // key is repo_path, inner key is worktree_path
    pub worktree_metadata: HashMap<String, HashMap<String, WorktreeMeta>>,
    pub default_editor: Option<String>, // "code", "cursor", "finder", "terminal"
}

fn get_config_path() -> PathBuf {
    let home = std::env::var("HOME").unwrap_or_else(|_| "/Users/yiche".to_string());
    let mut path = PathBuf::from(home);
    path.push(".config");
    path.push("git-worktree-manager");
    path.push("metadata.json");
    path
}

pub fn read_config() -> Result<AppConfig, String> {
    let path = get_config_path();
    if !path.exists() {
        return Ok(AppConfig::default());
    }

    let content = fs::read_to_string(&path)
        .map_err(|e| format!("Failed to read config file: {}", e))?;
    
    let config: AppConfig = serde_json::from_str(&content)
        .map_err(|e| format!("Failed to parse config file: {}", e))?;
    
    Ok(config)
}

pub fn write_config(config: &AppConfig) -> Result<(), String> {
    let path = get_config_path();
    
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create config directory: {}", e))?;
    }

    let content = serde_json::to_string_pretty(config)
        .map_err(|e| format!("Failed to serialize config: {}", e))?;
    
    fs::write(&path, content)
        .map_err(|e| format!("Failed to write config file: {}", e))?;
    
    Ok(())
}
