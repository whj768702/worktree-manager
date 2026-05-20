import React, { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { X, Settings, Code, Database, Info } from "lucide-react";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  showToast: (msg: string, type: "success" | "error" | "warning") => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  showToast,
}) => {
  const [defaultEditor, setDefaultEditor] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [configPath, setConfigPath] = useState<string>("");

  useEffect(() => {
    if (isOpen) {
      loadSettings();
    }
  }, [isOpen]);

  const loadSettings = async () => {
    try {
      const editor = await invoke<string | null>("get_default_editor");
      setDefaultEditor(editor || "");
      // 获取配置文件路径
      const home = await invoke<string>("get_home_dir");
      setConfigPath(`${home}/.config/git-worktree-manager/metadata.json`);
    } catch (e: any) {
      console.error("Failed to load settings:", e);
    }
  };

  const handleSaveEditor = async (editor: string) => {
    setLoading(true);
    try {
      await invoke("set_default_editor", { editor });
      setDefaultEditor(editor);
      showToast(`默认编辑器已设置为: ${editor}`, "success");
    } catch (e: any) {
      showToast("保存失败: " + e.toString(), "error");
    } finally {
      setLoading(false);
    }
  };

  const handleClearEditor = async () => {
    setLoading(true);
    try {
      await invoke("set_default_editor", { editor: "" });
      setDefaultEditor("");
      showToast("已清除默认编辑器设置", "success");
    } catch (e: any) {
      showToast("清除失败: " + e.toString(), "error");
    } finally {
      setLoading(false);
    }
  };

  const openConfigInFinder = async () => {
    try {
      await invoke("open_wt", { path: configPath.replace("/metadata.json", ""), tool: "finder" });
    } catch (e: any) {
      showToast("打开文件夹失败: " + e.toString(), "error");
    }
  };

  if (!isOpen) return null;

  const editors = [
    { id: "code", name: "VS Code", icon: "VSC", cmd: "code" },
    { id: "cursor", name: "Cursor", icon: "CSR", cmd: "cursor" },
    { id: "terminal", name: "Terminal", icon: "TRM", cmd: "open -a Terminal" },
    { id: "finder", name: "Finder", icon: "FND", cmd: "open" },
  ];

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-container settings-modal">
        <div className="modal-header">
          <h3>
            <Settings size={18} />
            设置
          </h3>
          <button className="close-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {/* Default Editor Section */}
          <div className="settings-section">
            <div className="settings-section-header">
              <Code size={16} />
              <span>默认编辑器</span>
            </div>
            <p className="settings-description">
              设置默认编辑器后，点击工作区的快捷打开按钮时将优先使用此编辑器
            </p>
            
            <div className="editor-options">
              {editors.map((editor) => (
                <button
                  key={editor.id}
                  className={`editor-option ${defaultEditor === editor.id ? "active" : ""}`}
                  onClick={() => handleSaveEditor(editor.id)}
                  disabled={loading}
                >
                  <span className="editor-icon">{editor.icon}</span>
                  <span className="editor-name">{editor.name}</span>
                  {defaultEditor === editor.id && (
                    <span className="editor-check">✓</span>
                  )}
                </button>
              ))}
            </div>

            {defaultEditor && (
              <button 
                className="btn" 
                onClick={handleClearEditor}
                disabled={loading}
                style={{ marginTop: "12px", fontSize: "12px", padding: "6px 12px" }}
              >
                清除默认编辑器
              </button>
            )}
          </div>

          {/* Config File Section */}
          <div className="settings-section">
            <div className="settings-section-header">
              <Database size={16} />
              <span>配置文件</span>
            </div>
            <p className="settings-description">
              所有数据（仓库列表、工作区状态、备注、标签）都存储在以下配置文件中：
            </p>
            
            <div className="config-path-display">
              <code>{configPath}</code>
            </div>

            <button 
              className="btn" 
              onClick={openConfigInFinder}
              style={{ marginTop: "12px", fontSize: "12px", padding: "6px 12px" }}
            >
              在 Finder 中打开配置文件夹
            </button>
          </div>

          {/* About Section */}
          <div className="settings-section">
            <div className="settings-section-header">
              <Info size={16} />
              <span>关于</span>
            </div>
            <div className="about-info">
              <p><strong>Git Worktree Manager</strong></p>
              <p className="version-text">版本 1.0.0</p>
              <p className="tech-stack">
                技术栈: Tauri v2 + React + TypeScript + Rust
              </p>
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn btn-primary" onClick={onClose}>
            完成
          </button>
        </div>
      </div>
    </div>
  );
};
