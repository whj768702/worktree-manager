import React, { useState, useEffect, KeyboardEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import { 
  Folder, Terminal, ShieldAlert, 
  Lock, Unlock, Trash2, User, Calendar, Tag, X
} from "lucide-react";

interface WorktreeInfo {
  path: string;
  name: string;
  commit_sha: string;
  branch: string;
  is_detached: boolean;
  is_locked: boolean;
  lock_reason: Option<string>;
  is_dirty: boolean;
  last_commit_msg: string;
  last_commit_author: string;
  last_commit_time: string;
  exists: boolean;
}

type Option<T> = T | null;

interface WorktreeFullInfo {
  info: WorktreeInfo;
  status: string;
  notes: string;
  tags: string[];
}

interface WorktreeCardProps {
  worktree: WorktreeFullInfo;
  repoPath: string;
  isMain: boolean;
  onRefresh: () => void;
  showToast: (msg: string, type: "success" | "error" | "warning") => void;
}

export const WorktreeCard: React.FC<WorktreeCardProps> = ({
  worktree,
  repoPath,
  isMain,
  onRefresh,
  showToast,
}) => {
  const { info, status: initialStatus, notes: initialNotes, tags: initialTags } = worktree;
  const [status, setStatus] = useState(initialStatus);
  const [notes, setNotes] = useState(initialNotes);
  const [tags, setTags] = useState<string[]>(initialTags || []);
  const [tagInput, setTagInput] = useState("");
  const [loading, setLoading] = useState(false);

  // Sync state if props change
  useEffect(() => {
    setStatus(initialStatus);
  }, [initialStatus]);

  useEffect(() => {
    setNotes(initialNotes);
  }, [initialNotes]);

  useEffect(() => {
    setTags(initialTags || []);
  }, [initialTags]);

  const saveMeta = async (newStatus: string, newNotes: string, newTags: string[]) => {
    try {
      await invoke("save_worktree_meta", {
        repoPath,
        wtPath: info.path,
        status: newStatus,
        notes: newNotes,
        tags: newTags,
      });
    } catch (e: any) {
      showToast("保存失败: " + e.toString(), "error");
    }
  };

  const handleAddTag = () => {
    const trimmedTag = tagInput.trim();
    if (trimmedTag && !tags.includes(trimmedTag)) {
      const newTags = [...tags, trimmedTag];
      setTags(newTags);
      setTagInput("");
      saveMeta(status, notes, newTags);
      showToast(`已添加标签 "${trimmedTag}"`, "success");
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    const newTags = tags.filter(t => t !== tagToRemove);
    setTags(newTags);
    saveMeta(status, notes, newTags);
    showToast(`已移除标签 "${tagToRemove}"`, "success");
  };

  const handleTagKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      handleAddTag();
    }
  };

  const handleStatusChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextStatus = e.target.value;
    setStatus(nextStatus);
    saveMeta(nextStatus, notes, tags);
    showToast(`状态更新为 "${nextStatus}"`, "success");
  };

  const handleNotesBlur = () => {
    if (notes !== initialNotes) {
      saveMeta(status, notes, tags);
      showToast("备注已保存", "success");
    }
  };

  const handleOpenTool = async (tool: "vscode" | "cursor" | "terminal" | "finder") => {
    try {
      await invoke("open_wt", { path: info.path, tool });
    } catch (e: any) {
      showToast(e.toString(), "error");
    }
  };

  const handleToggleLock = async () => {
    setLoading(true);
    try {
      if (info.is_locked) {
        await invoke("unlock_worktree", { repoPath, wtPath: info.path });
        showToast("工作区解锁成功", "success");
      } else {
        const reason = window.prompt("请输入锁定原因 (可选)：") || "手动锁定";
        await invoke("lock_worktree", { repoPath, wtPath: info.path, reason });
        showToast("工作区锁定成功", "success");
      }
      onRefresh();
    } catch (e: any) {
      showToast(e.toString(), "error");
    } finally {
      setLoading(false);
    }
  };

  const handleRemove = async () => {
    if (isMain) return;

    let confirmMsg = `确定要彻底删除工作区 "${info.name}" 吗？\n该路径下的所有未提交改动都将丢失！`;
    if (info.is_dirty) {
      confirmMsg = `⚠️【警告】该工作区有【未提交的代码改动】！\n强制删除将导致这些代码永久丢失。\n您确定要强制删除工作区 "${info.name}" 吗？`;
    }

    if (!window.confirm(confirmMsg)) {
      return;
    }

    setLoading(true);
    try {
      await invoke("delete_worktree", { 
        repoPath, 
        wtPath: info.path, 
        force: info.is_dirty // If dirty, force delete is required by Git
      });
      showToast("工作区删除成功！", "success");
      onRefresh();
    } catch (e: any) {
      // If failed due to dirty, ask if they want to force delete
      if (e.toString().includes("modified") || e.toString().includes("dirty")) {
        if (window.confirm("Git 提示工作区有未保存的修改。是否要强制删除？")) {
          try {
            await invoke("delete_worktree", { repoPath, wtPath: info.path, force: true });
            showToast("工作区强制删除成功！", "success");
            onRefresh();
            setLoading(false);
            return;
          } catch (err: any) {
            showToast("强制删除失败: " + err.toString(), "error");
          }
        }
      } else {
        showToast(e.toString(), "error");
      }
    } finally {
      setLoading(false);
    }
  };

  // Class mapping for status colors
  const getStatusColor = (val: string) => {
    switch (val) {
      case "开发中": return "rgba(99, 102, 241, 0.15)";
      case "测试中": return "rgba(245, 158, 11, 0.15)";
      case "已完成": return "rgba(16, 185, 129, 0.15)";
      case "已上线": return "rgba(6, 182, 212, 0.15)";
      default: return "rgba(255, 255, 255, 0.05)";
    }
  };

  const getStatusTextColor = (val: string) => {
    switch (val) {
      case "开发中": return "#a5b4fc";
      case "测试中": return "#fcd34d";
      case "已完成": return "#a7f3d0";
      case "已上线": return "#67e8f9";
      default: return "var(--text-secondary)";
    }
  };

  return (
    <div className={`worktree-card ${!info.exists ? "invalid" : ""}`}>
      {/* Title & Badges */}
      <div className="card-header">
        <div className="card-title-sec">
          <span className="card-name" title={info.name}>
            {isMain ? `${info.name} (主仓库)` : info.name}
          </span>
          <span className="card-path" title={info.path}>
            {info.path}
          </span>
        </div>
        
        <div className="card-badges">
          {!info.exists ? (
            <span className="badge badge-invalid">
              <ShieldAlert size={10} /> 路径丢失
            </span>
          ) : (
            <>
              <span className="badge badge-branch">
                {info.is_detached ? "DETACHED" : info.branch}
              </span>
              {info.is_locked && (
                <span className="badge badge-locked" title={info.lock_reason || "被锁定"}>
                  <Lock size={10} /> 已锁定
                </span>
              )}
              {info.is_dirty && (
                <span className="badge badge-dirty">
                  已改动
                </span>
              )}
            </>
          )}
        </div>
      </div>

      {/* Commit Info */}
      {info.exists && info.commit_sha && (
        <div className="commit-info">
          <div className="commit-msg" title={info.last_commit_msg}>
            {info.last_commit_msg || "(无最新提交信息)"}
          </div>
          <div className="commit-meta">
            <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
              <User size={10} /> {info.last_commit_author || "未知"}
            </span>
            <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
              <Calendar size={10} /> {info.last_commit_time || "刚刚"}
            </span>
          </div>
        </div>
      )}

      {/* Interactive: Status Tag Select */}
      <div className="card-interactive">
        <div className="status-select-container">
          <select 
            className="select-modern" 
            value={status} 
            onChange={handleStatusChange}
            style={{
              backgroundColor: getStatusColor(status),
              color: getStatusTextColor(status),
              borderColor: getStatusTextColor(status) + "22",
              fontWeight: 600
            }}
          >
            <option value="开发中" style={{ backgroundColor: "#121625", color: "#a5b4fc" }}>开发中</option>
            <option value="测试中" style={{ backgroundColor: "#121625", color: "#fcd34d" }}>测试中</option>
            <option value="已完成" style={{ backgroundColor: "#121625", color: "#a7f3d0" }}>已完成</option>
            <option value="已上线" style={{ backgroundColor: "#121625", color: "#67e8f9" }}>已上线</option>
          </select>
        </div>
      </div>

      {/* Tags Section */}
      <div className="tags-container">
        <div className="tags-list">
          {tags.map(tag => (
            <span key={tag} className="tag-item">
              <Tag size={10} />
              {tag}
              <button 
                className="tag-remove-btn"
                onClick={() => handleRemoveTag(tag)}
                title="移除标签"
              >
                <X size={10} />
              </button>
            </span>
          ))}
        </div>
        <div className="tag-input-wrapper">
          <Tag size={12} className="tag-input-icon" />
          <input
            type="text"
            className="tag-input"
            placeholder="添加标签 (回车添加)"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={handleTagKeyDown}
            onBlur={handleAddTag}
          />
        </div>
      </div>

      {/* Interactive: Custom Notes */}
      <div className="notes-input-container">
        <textarea
          className="notes-textarea"
          placeholder="添加自定义开发备注/工作任务记录..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          onBlur={handleNotesBlur}
        />
      </div>

      {/* Actions Footer */}
      <div className="card-actions">
        <div className="open-group">
          {info.exists && (
            <>
              <button 
                className="tool-btn" 
                onClick={() => handleOpenTool("vscode")} 
                title="用 VS Code 打开"
              >
                VSC
              </button>
              <button 
                className="tool-btn" 
                onClick={() => handleOpenTool("cursor")} 
                title="用 Cursor 打开"
              >
                CSR
              </button>
              <button 
                className="tool-btn" 
                onClick={() => handleOpenTool("terminal")} 
                title="用 Terminal 打开"
              >
                <Terminal size={14} />
              </button>
              <button 
                className="tool-btn" 
                onClick={() => handleOpenTool("finder")} 
                title="在 Finder 中显示"
              >
                <Folder size={14} />
              </button>
            </>
          )}
        </div>

        <div style={{ display: "flex", gap: "8px" }}>
          {!isMain && info.exists && (
            <button 
              className="tool-btn" 
              onClick={handleToggleLock}
              disabled={loading}
              title={info.is_locked ? "解锁工作区" : "锁定工作区"}
            >
              {info.is_locked ? <Unlock size={14} /> : <Lock size={14} />}
            </button>
          )}

          {!isMain && (
            <button 
              className="danger-btn" 
              onClick={handleRemove}
              disabled={loading || (info.exists && info.is_locked)}
              title={info.is_locked ? "锁定中，需先解锁才能删除" : "彻底删除该工作区目录"}
            >
              <Trash2 size={12} />
              删除
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
