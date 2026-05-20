import React, { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { X, Plus, Info } from "lucide-react";

interface AddWorktreeModalProps {
  isOpen: boolean;
  onClose: () => void;
  repoPath: string;
  onSuccess: () => void;
  showToast: (msg: string, type: "success" | "error" | "warning") => void;
}

export const AddWorktreeModal: React.FC<AddWorktreeModalProps> = ({
  isOpen,
  onClose,
  repoPath,
  onSuccess,
  showToast,
}) => {
  const [folderName, setFolderName] = useState("");
  const [useExistingBranch, setUseExistingBranch] = useState(true);
  const [existingBranch, setExistingBranch] = useState("");
  const [newBranchName, setNewBranchName] = useState("");
  const [baseBranch, setBaseBranch] = useState("");
  const [branches, setBranches] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  // Auto-generate absolute path sibling to the repository
  const parentDir = repoPath.substring(0, repoPath.lastIndexOf("/"));
  const computedPath = folderName.trim() 
    ? `${parentDir}/${folderName.trim()}`
    : "";

  // Load branches
  useEffect(() => {
    if (isOpen && repoPath) {
      const fetchBranches = async () => {
        try {
          const list: string[] = await invoke("get_repo_branches", { repoPath });
          setBranches(list);
          if (list.length > 0) {
            setExistingBranch(list[0]);
            // Find main/master/dev for base branch default
            const defaultBase = list.find(b => b === "main" || b === "master" || b === "dev") || list[0];
            setBaseBranch(defaultBase);
          }
        } catch (e: any) {
          showToast("获取分支失败: " + e.toString(), "error");
        }
      };
      fetchBranches();
    }
  }, [isOpen, repoPath]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!folderName.trim()) {
      showToast("请输入工作区文件夹名称", "warning");
      return;
    }
    if (useExistingBranch && !existingBranch) {
      showToast("请选择一个已有分支", "warning");
      return;
    }
    if (!useExistingBranch && !newBranchName.trim()) {
      showToast("请输入新分支名称", "warning");
      return;
    }

    setLoading(true);
    try {
      const targetBranch = useExistingBranch ? existingBranch : newBranchName.trim();
      
      await invoke("create_worktree", {
        repoPath,
        wtPath: computedPath,
        branch: targetBranch,
        isNew: !useExistingBranch,
        baseBranch: !useExistingBranch && baseBranch ? baseBranch : null,
      });

      showToast(`成功创建工作区 "${folderName.trim()}"！`, "success");
      onSuccess();
      onClose();
      // Reset state
      setFolderName("");
      setNewBranchName("");
    } catch (e: any) {
      showToast(e.toString(), "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-container">
        <div className="modal-header">
          <h3>新建 Git Worktree</h3>
          <button className="close-btn" onClick={onClose} disabled={loading}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {/* Folder Name */}
            <div className="form-group">
              <label>工作区文件夹名称</label>
              <input
                className="input-modern"
                type="text"
                placeholder="例如: feature-login"
                value={folderName}
                onChange={(e) => setFolderName(e.target.value)}
                disabled={loading}
                autoFocus
              />
              {computedPath && (
                <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "4px", wordBreak: "break-all" }}>
                  📁 目标磁盘路径: <span style={{ color: "var(--primary-hover)" }}>{computedPath}</span>
                </div>
              )}
            </div>

            {/* Branch Mode Choice */}
            <div className="form-group">
              <label>分支设置</label>
              <div style={{ display: "flex", gap: "24px", marginTop: "4px" }}>
                <label className="checkbox-label">
                  <input
                    type="radio"
                    name="branchMode"
                    checked={useExistingBranch}
                    onChange={() => setUseExistingBranch(true)}
                    disabled={loading}
                  />
                  使用已有分支
                </label>
                <label className="checkbox-label">
                  <input
                    type="radio"
                    name="branchMode"
                    checked={!useExistingBranch}
                    onChange={() => setUseExistingBranch(false)}
                    disabled={loading}
                  />
                  新建独立分支
                </label>
              </div>
            </div>

            {/* Existing Branch Selection */}
            {useExistingBranch ? (
              <div className="form-group">
                <label>选择已有分支</label>
                <select
                  className="select-modern"
                  value={existingBranch}
                  onChange={(e) => setExistingBranch(e.target.value)}
                  disabled={loading || branches.length === 0}
                >
                  {branches.map(b => (
                    <option key={b} value={b} style={{ backgroundColor: "#121625" }}>{b}</option>
                  ))}
                </select>
                {branches.length === 0 && (
                  <div style={{ fontSize: "11px", color: "var(--danger)" }}>
                    未检测到本地分支。
                  </div>
                )}
              </div>
            ) : (
              /* New Branch Inputs */
              <>
                <div className="form-group">
                  <label>新分支名称</label>
                  <input
                    className="input-modern"
                    type="text"
                    placeholder="例如: feature/user-auth"
                    value={newBranchName}
                    onChange={(e) => setNewBranchName(e.target.value)}
                    disabled={loading}
                  />
                </div>
                <div className="form-group">
                  <label>基准分支 (Base Branch)</label>
                  <select
                    className="select-modern"
                    value={baseBranch}
                    onChange={(e) => setBaseBranch(e.target.value)}
                    disabled={loading || branches.length === 0}
                  >
                    {branches.map(b => (
                      <option key={b} value={b} style={{ backgroundColor: "#121625" }}>{b}</option>
                    ))}
                  </select>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "flex", alignItems: "center", gap: "4px" }}>
                    <Info size={10} /> 新分支将基于此分支的最新状态切出
                  </span>
                </div>
              </>
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn" onClick={onClose} disabled={loading}>
              取消
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              <Plus size={16} />
              {loading ? "创建中..." : "创建工作区"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
