import React, { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { GitBranch, Plus, Trash2, FolderSync, Settings } from "lucide-react";

interface RepositoryConfig {
  path: string;
  name: string;
}

interface RepoSidebarProps {
  repositories: RepositoryConfig[];
  activeRepo: RepositoryConfig | null;
  onSelectRepo: (repo: RepositoryConfig) => void;
  onAddRepo: (repos: RepositoryConfig[]) => void;
  onOpenScanModal: () => void;
  onOpenSettings: () => void;
  showToast: (msg: string, type: "success" | "error" | "warning") => void;
}

export const RepoSidebar: React.FC<RepoSidebarProps> = ({
  repositories,
  activeRepo,
  onSelectRepo,
  onAddRepo,
  onOpenScanModal,
  onOpenSettings,
  showToast,
}) => {
  const [newRepoPath, setNewRepoPath] = useState("");
  const [loading, setLoading] = useState(false);

  const handleAddRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRepoPath.trim()) return;

    setLoading(true);
    // Extrapolate name from path
    const parts = newRepoPath.trim().split("/");
    const name = parts[parts.length - 1] || "Git Repository";

    // 创建超时 Promise
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error("请求超时，请检查路径是否有效或网络是否正常")), 10000);
    });

    try {
      // 使用 Promise.race 添加超时保护
      const invokePromise = invoke<RepositoryConfig[]>("add_repository", {
        path: newRepoPath.trim(),
        name,
      });
      
      const updatedList = await Promise.race([invokePromise, timeoutPromise]);
      onAddRepo(updatedList);
      setNewRepoPath("");
      showToast("成功添加 Git 仓库！", "success");
      
      // Auto select the new repo if none active
      if (!activeRepo && updatedList.length > 0) {
        // select the matching one
        const newlyAdded = updatedList.find(r => r.path === newRepoPath.trim());
        if (newlyAdded) onSelectRepo(newlyAdded);
      }
    } catch (e: any) {
      // 检查是否是超时错误
      if (e.message && e.message.includes("请求超时")) {
        showToast(e.message, "error");
      } else {
        showToast(e.toString(), "error");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveRepo = async (path: string, e: React.MouseEvent) => {
    e.stopPropagation(); // Avoid triggering repo selection
    
    if (!window.confirm("确定要取消管理该仓库吗？（这不会删除您磁盘上的任何代码目录）")) {
      return;
    }

    try {
      const updatedList: RepositoryConfig[] = await invoke("remove_repository", { path });
      onAddRepo(updatedList);
      showToast("已移除仓库管理", "success");
    } catch (e: any) {
      showToast(e.toString(), "error");
    }
  };

  return (
    <div className="sidebar">
      <div className="sidebar-header">
        <GitBranch className="logo-icon" size={24} />
        <h1>Worktree Manager</h1>
        <button 
          className="sidebar-settings-btn"
          onClick={onOpenSettings}
          title="设置"
        >
          <Settings size={16} />
        </button>
      </div>

      <div className="repo-list-container">
        <span className="repo-list-title">已管理仓库 ({repositories.length})</span>
        {repositories.length === 0 ? (
          <div style={{ color: "var(--text-muted)", padding: "16px 8px", fontSize: "12px", textAlign: "center" }}>
            暂无管理仓库，请在下方添加或批量扫描。
          </div>
        ) : (
          repositories.map((repo) => (
            <div
              key={repo.path}
              className={`repo-item ${activeRepo?.path === repo.path ? "active" : ""}`}
              onClick={() => onSelectRepo(repo)}
            >
              <div className="repo-info">
                <span className="repo-name">{repo.name}</span>
                <span className="repo-path">{repo.path}</span>
              </div>
              <div className="repo-actions">
                <button
                  className="icon-btn-sm"
                  onClick={(e) => handleRemoveRepo(repo.path, e)}
                  title="取消管理该仓库"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="sidebar-footer">
        <form onSubmit={handleAddRepo} style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <input
            className="input-modern"
            style={{ padding: "8px 12px", fontSize: "12px" }}
            type="text"
            placeholder="Git 仓库的绝对路径"
            value={newRepoPath}
            onChange={(e) => setNewRepoPath(e.target.value)}
            disabled={loading}
          />
          <button 
            type="submit" 
            className="btn btn-primary"
            style={{ padding: "8px 12px", justifyContent: "center", fontSize: "12px" }}
            disabled={loading || !newRepoPath.trim()}
          >
            <Plus size={14} />
            手动添加仓库
          </button>
        </form>
        <button
          className="btn"
          style={{ padding: "8px 12px", justifyContent: "center", fontSize: "12px" }}
          onClick={onOpenScanModal}
        >
          <FolderSync size={14} />
          批量扫描导入
        </button>
      </div>
    </div>
  );
};
