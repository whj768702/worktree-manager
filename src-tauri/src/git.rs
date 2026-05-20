use serde::{Deserialize, Serialize};
use std::path::Path;
use std::process::Command;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct WorktreeInfo {
    pub path: String,
    pub name: String,
    pub commit_sha: String,
    pub branch: String,
    pub is_detached: bool,
    pub is_locked: bool,
    pub lock_reason: Option<String>,
    pub is_dirty: bool,
    pub last_commit_msg: String,
    pub last_commit_author: String,
    pub last_commit_time: String,
    pub exists: bool,
}

// Helper to run a command and return stdout or an error message
fn run_git_cmd(cwd: &str, args: &[&str]) -> Result<String, String> {
    let output = Command::new("git")
        .args(args)
        .current_dir(cwd)
        .output()
        .map_err(|e| format!("Failed to execute git command: {}", e))?;

    if output.status.success() {
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        Ok(stdout)
    } else {
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();
        Err(format!("Git error (args={:?}): {}", args, stderr.trim()))
    }
}

pub fn list_worktrees(repo_path: &str) -> Result<Vec<WorktreeInfo>, String> {
    let output = run_git_cmd(repo_path, &["worktree", "list", "--porcelain"])?;
    
    let mut worktrees = Vec::new();
    let mut current_wt_path = String::new();
    let mut current_sha = String::new();
    let mut current_branch = String::new();
    let mut is_detached = false;
    let mut is_locked = false;
    let mut lock_reason = None;

    for line in output.lines() {
        if line.is_empty() {
            if !current_wt_path.is_empty() {
                // Done parsing one worktree block, finalize it
                let exists = Path::new(&current_wt_path).exists();
                let folder_name = Path::new(&current_wt_path)
                    .file_name()
                    .and_then(|n| n.to_str())
                    .unwrap_or("")
                    .to_string();

                let mut is_dirty = false;
                let mut last_commit_msg = String::new();
                let mut last_commit_author = String::new();
                let mut last_commit_time = String::new();

                if exists {
                    // Check if dirty
                    if let Ok(status_out) = run_git_cmd(&current_wt_path, &["status", "--porcelain"]) {
                        is_dirty = !status_out.trim().is_empty();
                    }
                    
                    // Get last commit info: hash|author|subject|relative_time
                    if let Ok(commit_out) = run_git_cmd(
                        &current_wt_path,
                        &["log", "-1", "--format=%h|%an|%s|%cr"],
                    ) {
                        let parts: Vec<&str> = commit_out.trim().split('|').collect();
                        if parts.len() >= 4 {
                            last_commit_author = parts[1].to_string();
                            last_commit_msg = parts[2].to_string();
                            last_commit_time = parts[3].to_string();
                        }
                    }
                }

                // Only add valid worktrees with a non-empty path
                if !current_wt_path.is_empty() {
                    worktrees.push(WorktreeInfo {
                        path: current_wt_path.clone(),
                        name: folder_name,
                        commit_sha: current_sha.clone(),
                        branch: current_branch.clone(),
                        is_detached,
                        is_locked,
                        lock_reason: lock_reason.clone(),
                        is_dirty,
                        last_commit_msg,
                        last_commit_author,
                        last_commit_time,
                        exists,
                    });
                }

                // Reset
                current_wt_path.clear();
                current_sha.clear();
                current_branch.clear();
                is_detached = false;
                is_locked = false;
                lock_reason = None;
            }
            continue;
        }

        if let Some(path) = line.strip_prefix("worktree ") {
            current_wt_path = path.trim().to_string();
        } else if let Some(sha) = line.strip_prefix("HEAD ") {
            current_sha = sha.trim().to_string();
        } else if let Some(branch_ref) = line.strip_prefix("branch ") {
            let branch = branch_ref.trim();
            current_branch = if let Some(stripped) = branch.strip_prefix("refs/heads/") {
                stripped.to_string()
            } else {
                branch.to_string()
            };
        } else if line == "detached" {
            is_detached = true;
        } else if line == "locked" {
            is_locked = true;
        } else if let Some(reason) = line.strip_prefix("locked ") {
            is_locked = true;
            lock_reason = Some(reason.trim().to_string());
        }
    }

    // Handle last item in case of missing trailing newline
    if !current_wt_path.is_empty() {
        let exists = Path::new(&current_wt_path).exists();
        let folder_name = Path::new(&current_wt_path)
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("")
            .to_string();

        let mut is_dirty = false;
        let mut last_commit_msg = String::new();
        let mut last_commit_author = String::new();
        let mut last_commit_time = String::new();

        if exists {
            if let Ok(status_out) = run_git_cmd(&current_wt_path, &["status", "--porcelain"]) {
                is_dirty = !status_out.trim().is_empty();
            }
            
            if let Ok(commit_out) = run_git_cmd(
                &current_wt_path,
                &["log", "-1", "--format=%h|%an|%s|%cr"],
            ) {
                let parts: Vec<&str> = commit_out.trim().split('|').collect();
                if parts.len() >= 4 {
                    last_commit_author = parts[1].to_string();
                    last_commit_msg = parts[2].to_string();
                    last_commit_time = parts[3].to_string();
                }
            }
        }

        worktrees.push(WorktreeInfo {
            path: current_wt_path,
            name: folder_name,
            commit_sha: current_sha,
            branch: current_branch,
            is_detached,
            is_locked,
            lock_reason,
            is_dirty,
            last_commit_msg,
            last_commit_author,
            last_commit_time,
            exists,
        });
    }

    Ok(worktrees)
}

pub fn get_branches(repo_path: &str) -> Result<Vec<String>, String> {
    let output = run_git_cmd(repo_path, &["branch", "--format=%(refname:short)"])?;
    let mut branches: Vec<String> = output
        .lines()
        .map(|line| line.trim().to_string())
        .filter(|line| !line.is_empty())
        .collect();
    
    // Sort and dedup just in case
    branches.sort();
    branches.dedup();
    Ok(branches)
}

pub fn add_worktree(
    repo_path: &str,
    wt_path: &str,
    branch: &str,
    is_new: bool,
    base_branch: Option<&str>,
) -> Result<(), String> {
    let mut args = vec!["worktree", "add"];
    
    // If it's a new branch
    if is_new {
        args.push("-b");
        args.push(branch);
        args.push(wt_path);
        if let Some(base) = base_branch {
            args.push(base);
        }
    } else {
        args.push(wt_path);
        args.push(branch);
    }

    run_git_cmd(repo_path, &args)?;
    Ok(())
}

pub fn remove_worktree(repo_path: &str, wt_path: &str, force: bool) -> Result<(), String> {
    let mut args = vec!["worktree", "remove"];
    if force {
        args.push("--force");
    }
    args.push(wt_path);

    run_git_cmd(repo_path, &args)?;
    Ok(())
}

pub fn lock_worktree(repo_path: &str, wt_path: &str, reason: &str) -> Result<(), String> {
    run_git_cmd(
        repo_path,
        &["worktree", "lock", "--reason", reason, wt_path],
    )?;
    Ok(())
}

pub fn unlock_worktree(repo_path: &str, wt_path: &str) -> Result<(), String> {
    run_git_cmd(repo_path, &["worktree", "unlock", wt_path])?;
    Ok(())
}

pub fn prune_worktrees(repo_path: &str) -> Result<(), String> {
    run_git_cmd(repo_path, &["worktree", "prune"])?;
    Ok(())
}
