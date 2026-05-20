import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { RepoSidebar } from "./components/RepoSidebar";
import { WorktreeCard } from "./components/WorktreeCard";
import { AddWorktreeModal } from "./components/AddWorktreeModal";
import { ScanRepoModal } from "./components/ScanRepoModal";
import { SettingsModal } from "./components/SettingsModal";
import { 
  GitBranch, Folder, RefreshCw, Plus, 
  Sparkles, Compass, AlertCircle, Trash 
} from "lucide-react";
import "./App.css";

interface RepositoryConfig {
  path: string;
  name: string;
}

interface WorktreeInfo {
  path: string;
  name: string;
  commit_sha: string;
  branch: string;
  is_detached: boolean;
  is_locked: boolean;
  lock_reason: string | null;
  is_dirty: boolean;
  last_commit_msg: string;
  last_commit_author: string;
  last_commit_time: string;
  exists: boolean;
}

interface WorktreeFullInfo {
  info: WorktreeInfo;
  status: string;
  notes: string;
  tags: string[];
}

interface ToastState {
  message: string;
  type: "success" | "error" | "warning";
}

function App() {
  const [repositories, setRepositories] = useState<RepositoryConfig[]>([]);
  const [activeRepo, setActiveRepo] = useState<RepositoryConfig | null>(null);
  const [worktrees, setWorktrees] = useState<WorktreeFullInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Modals
  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);

  // Show Toast
  const showToast = (message: string, type: "success" | "error" | "warning") => {
    setToast({ message, type });
  };

  // Auto-hide Toast
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => {
        setToast(null);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  // Load repositories on startup
  useEffect(() => {
    const init = async () => {
      try {
        const list: RepositoryConfig[] = await invoke("get_repositories");
        setRepositories(list);
        if (list.length > 0) {
          setActiveRepo(list[0]);
        }
      } catch (e: any) {
        showToast("初始化加载仓库配置失败: " + e.toString(), "error");
      }
    };
    init();
  }, []);

  // Fetch worktrees when active repo changes
  useEffect(() => {
    if (activeRepo) {
      loadWorktrees();
    } else {
      setWorktrees([]);
    }
  }, [activeRepo]);

  const loadWorktrees = async () => {
    if (!activeRepo) return;
    setLoading(true);
    try {
      const list: WorktreeFullInfo[] = await invoke("get_worktree_list", {
        repoPath: activeRepo.path,
      });
      setWorktrees(list);
    } catch (e: any) {
      showToast("获取 Worktree 列表失败: " + e.toString(), "error");
    } finally {
      setLoading(false);
    }
  };

  const handlePrune = async () => {
    if (!activeRepo) return;
    if (!window.confirm("整理操作 (Prune) 将清理 Git 内部失效的 Worktree 指针（例如已被直接手动删除目录的工作区）。这非常安全。是否继续？")) {
      return;
    }
    
    setLoading(true);
    try {
      await invoke("prune_worktrees", { repoPath: activeRepo.path });
      showToast("已完成垃圾指针清理 (Prune)！", "success");
      loadWorktrees();
    } catch (e: any) {
      showToast("清理失败: " + e.toString(), "error");
    } finally {
      setLoading(false);
    }
  };

  // Helper stats
  const totalCount = worktrees.length;
  const devCount = worktrees.filter(w => w.status === "开发中").length;
  const testCount = worktrees.filter(w => w.status === "测试中").length;
  const doneCount = worktrees.filter(w => w.status === "已完成" || w.status === "已上线").length;

  return (
    <div className="app-container">
      {/* Sidebar */}
      <RepoSidebar
        repositories={repositories}
        activeRepo={activeRepo}
        onSelectRepo={setActiveRepo}
        onAddRepo={setRepositories}
        onOpenScanModal={() => setScanModalOpen(true)}
        onOpenSettings={() => setSettingsModalOpen(true)}
        showToast={showToast}
      />

      {/* Main Content Area */}
      <div className="main-content">
        {activeRepo ? (
          <>
            {/* Header */}
            <div className="main-header">
              <div className="current-repo-info">
                <h2>{activeRepo.name}</h2>
                <div className="current-repo-path">
                  <Folder size={12} style={{ color: "var(--primary-hover)" }} />
                  <span>{activeRepo.path}</span>
                </div>
              </div>

              <div className="header-actions">
                <button className="btn" onClick={loadWorktrees} disabled={loading} title="刷新工作区状态">
                  <RefreshCw size={14} className={loading ? "spin" : ""} />
                  刷新
                </button>
                <button className="btn" onClick={handlePrune} disabled={loading} title="清理无效指针 (Prune)">
                  <Trash size={14} />
                  整理指针 (Prune)
                </button>
                <button className="btn btn-primary" onClick={() => setAddModalOpen(true)}>
                  <Plus size={14} />
                  新建工作区
                </button>
              </div>
            </div>

            {/* Dashboard Content */}
            <div className="dashboard-content">
              {/* Stats Banner */}
              <div className="dashboard-stats">
                <div className="stat-card">
                  <div className="stat-icon" style={{ color: "var(--info)" }}>
                    <Compass size={20} />
                  </div>
                  <div className="stat-info">
                    <span className="stat-val">{totalCount}</span>
                    <span className="stat-label">总工作区</span>
                  </div>
                </div>

                <div className="stat-card">
                  <div className="stat-icon" style={{ color: "var(--primary)" }}>
                    <Sparkles size={20} />
                  </div>
                  <div className="stat-info">
                    <span className="stat-val">{devCount}</span>
                    <span className="stat-label">开发中</span>
                  </div>
                </div>

                <div className="stat-card">
                  <div className="stat-icon" style={{ color: "var(--warning)" }}>
                    <AlertCircle size={20} />
                  </div>
                  <div className="stat-info">
                    <span className="stat-val">{testCount}</span>
                    <span className="stat-label">测试中</span>
                  </div>
                </div>

                <div className="stat-card">
                  <div className="stat-icon" style={{ color: "var(--success)" }}>
                    <GitBranch size={20} />
                  </div>
                  <div className="stat-info">
                    <span className="stat-val">{doneCount}</span>
                    <span className="stat-label">已完成/上线</span>
                  </div>
                </div>
              </div>

              {/* Worktree Grid list */}
              {worktrees.length === 0 ? (
                <div style={{
                  padding: "80px 20px", 
                  textAlign: "center", 
                  background: "var(--bg-surface)",
                  borderRadius: "var(--radius-lg)",
                  border: "1px dashed var(--border-color)",
                  color: "var(--text-muted)"
                }}>
                  <GitBranch size={48} style={{ marginBottom: "16px", opacity: 0.5 }} />
                  <h3>暂无工作区 (Worktree)</h3>
                  <p style={{ marginTop: "8px", fontSize: "13px" }}>该仓库仅有主工作区。点击右上角"新建工作区"按钮来创建独立的分支与代码目录吧！</p>
                </div>
              ) : (
                <div className="worktree-grid">
                  {worktrees.filter(wt => wt && wt.info && wt.info.path).map((wt, idx) => (
                    <WorktreeCard
                      key={wt.info.path}
                      worktree={wt}
                      repoPath={activeRepo.path}
                      isMain={idx === 0} // In porcelain output, the first is always the main repository
                      onRefresh={loadWorktrees}
                      showToast={showToast}
                    />
                  ))}
                </div>
              )}
            </div>
          </>
        ) : (
          /* Welcome Screen when no repo is active */
          <div className="welcome-screen">
            <GitBranch className="welcome-logo" size={64} />
            <h2>Git Worktree 可视化管理器</h2>
            <p>
              这是一个极度轻量且优雅的 Git 工作区管理工具。它可以帮助您通过独立的多目录开发模式，
              避免在单个目录里频繁切换分支（Stash / Checkouts），同时支持记录各开发分支的任务状态和自定义备注！
            </p>
            <div className="welcome-actions">
              <button className="btn btn-primary" onClick={() => setScanModalOpen(true)}>
                批量扫描导入仓库
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      <ScanRepoModal
        isOpen={scanModalOpen}
        onClose={() => setScanModalOpen(false)}
        onScanComplete={(list) => {
          setRepositories(list);
          if (list.length > 0 && !activeRepo) {
            setActiveRepo(list[0]);
          }
        }}
        showToast={showToast}
      />

      {activeRepo && (
        <AddWorktreeModal
          isOpen={addModalOpen}
          onClose={() => setAddModalOpen(false)}
          repoPath={activeRepo.path}
          onSuccess={loadWorktrees}
          showToast={showToast}
        />
      )}

      <SettingsModal
        isOpen={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        showToast={showToast}
      />

      {/* Toast Notification */}
      {toast && (
        <div className={`toast-msg ${toast.type}`}>
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}

export default App;
