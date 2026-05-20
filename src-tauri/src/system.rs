use std::path::Path;
use std::process::Command;

pub fn open_in_finder(path: &str) -> Result<(), String> {
    let output = Command::new("open")
        .arg(path)
        .output()
        .map_err(|e| format!("Failed to open in Finder: {}", e))?;

    if output.status.success() {
        Ok(())
    } else {
        Err(String::from_utf8_lossy(&output.stderr).to_string())
    }
}

pub fn open_in_terminal(path: &str) -> Result<(), String> {
    let output = Command::new("open")
        .args(&["-a", "Terminal", path])
        .output()
        .map_err(|e| format!("Failed to open in Terminal: {}", e))?;

    if output.status.success() {
        Ok(())
    } else {
        Err(String::from_utf8_lossy(&output.stderr).to_string())
    }
}

pub fn open_in_vscode(path: &str) -> Result<(), String> {
    // 1. Try launching 'code' directly from PATH
    let res = Command::new("code").arg(path).status();
    
    if let Ok(status) = res {
        if status.success() {
            return Ok(());
        }
    }

    // 2. Fallback to standard macOS VS Code location
    let fallback_path = "/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code";
    if Path::new(fallback_path).exists() {
        let output = Command::new(fallback_path)
            .arg(path)
            .output()
            .map_err(|e| format!("Failed to run VS Code fallback: {}", e))?;
        if output.status.success() {
            return Ok(());
        }
    }

    Err("VS Code CLI (code) is not found in PATH, and the application was not found in /Applications. Please install the 'code' command in your shell.".to_string())
}

pub fn open_in_cursor(path: &str) -> Result<(), String> {
    // 1. Try launching 'cursor' directly from PATH
    let res = Command::new("cursor").arg(path).status();
    
    if let Ok(status) = res {
        if status.success() {
            return Ok(());
        }
    }

    // 2. Fallback to standard macOS Cursor location
    let fallback_path = "/Applications/Cursor.app/Contents/Resources/app/bin/cursor";
    if Path::new(fallback_path).exists() {
        let output = Command::new(fallback_path)
            .arg(path)
            .output()
            .map_err(|e| format!("Failed to run Cursor fallback: {}", e))?;
        if output.status.success() {
            return Ok(());
        }
    }

    // 3. Alternate macOS Cursor location
    let alt_fallback = "/Applications/Cursor.app/Contents/MacOS/Cursor";
    if Path::new(alt_fallback).exists() {
        let output = Command::new("open")
            .args(&["-a", "Cursor", path])
            .output()
            .map_err(|e| format!("Failed to run Cursor open fallback: {}", e))?;
        if output.status.success() {
            return Ok(());
        }
    }

    Err("Cursor CLI (cursor) is not found in PATH, and the application was not found in /Applications.".to_string())
}
