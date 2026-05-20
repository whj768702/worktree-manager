import React, { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { FolderSearch, X, CheckCircle } from "lucide-react";

interface RepositoryConfig {
  path: string;
  name: string;
}

interface ScanRepoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScanComplete: (repos: RepositoryConfig[]) => void;
  showToast: (msg: string, type: "success" | "error" | "warning") => void;
}

export const ScanRepoModal: React.FC<ScanRepoModalProps> = ({
  isOpen,
  onClose,
  onScanComplete,
  showToast,
}) => {
  const [scanPath, setScanPath] = useState<string>("/Users/yiche/github");
  const [loading, setLoading] = useState<boolean>(false);
  const [discovered, setDiscovered] = useState<RepositoryConfig[]>([]);
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());

  if (!isOpen) return null;

  const handleScan = async () => {
    if (!scanPath.trim()) {
      showToast("请输入需要扫描的目录路径", "warning");
      return;
    }

    setLoading(true);
    setDiscovered([]);
    setSelectedPaths(new Set());
    
    // 创建超时 Promise (扫描目录可能需要更长时间)
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error("扫描超时，可能是目录路径无效或包含大量子目录")), 30000);
    });

    try {
      const invokePromise = invoke<RepositoryConfig[]>("scan_repositories", {
        parentPath: scanPath.trim(),
      });
      
      const result = await Promise.race([invokePromise, timeoutPromise]);
      setDiscovered(result);
      // Auto-select all by default
      setSelectedPaths(new Set(result.map(r => r.path)));
      
      if (result.length === 0) {
        showToast("未在该目录下找到任何 Git 仓库", "warning");
      } else {
        showToast(`成功扫描出 ${result.length} 个 Git 仓库！`, "success");
      }
    } catch (e: any) {
      if (e.message && e.message.includes("扫描超时")) {
        showToast(e.message, "error");
      } else {
        showToast(e.toString(), "error");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleToggleSelect = (path: string) => {
    const next = new Set(selectedPaths);
    if (next.has(path)) {
      next.delete(path);
    } else {
      next.add(path);
    }
    setSelectedPaths(next);
  };

  const handleToggleSelectAll = () => {
    if (selectedPaths.size === discovered.length) {
      setSelectedPaths(new Set());
    } else {
      setSelectedPaths(new Set(discovered.map(r => r.path)));
    }
  };

  const handleImport = async () => {
    if (selectedPaths.size === 0) {
      showToast("请至少选择一个仓库进行导入", "warning");
      return;
    }

    setLoading(true);
    let successCount = 0;
    
    // 为每个导入操作添加超时
    const importTimeout = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error("导入超时，请重试")), 15000);
    });

    for (const path of selectedPaths) {
      const repo = discovered.find(r => r.path === path);
      if (repo) {
        try {
          const invokePromise = invoke("add_repository", {
            path: repo.path,
            name: repo.name,
          });
          await Promise.race([invokePromise, importTimeout]);
          successCount++;
        } catch (e: any) {
          // Ignore duplicates error but log others
          if (e.toString().includes("已被添加")) {
            // Already added, count as success in display or skip
            successCount++; // Count as success too
          } else {
            console.error(`Failed to add ${repo.name}:`, e);
          }
        }
      }
    }

    // Retrieve full repository list to make sure parent is updated
    try {
      const getRepoTimeout = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error("获取仓库列表超时")), 5000);
      });
      
      const invokePromise = invoke<RepositoryConfig[]>("get_repositories");
      const currentList = await Promise.race([invokePromise, getRepoTimeout]);
      onScanComplete(currentList);
      showToast(`成功导入 ${successCount} 个 Git 仓库！`, "success");
      onClose();
    } catch (e: any) {
      if (e.message && e.message.includes("超时")) {
        showToast(e.message, "error");
      } else {
        showToast(e.toString(), "error");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-container">
        <div className="modal-header">
          <h3>批量扫描 Git 仓库</h3>
          <button className="close-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        
        <div className="modal-body">
          <div className="form-group">
            <label>扫描文件夹路径</label>
            <div style={{ display: "flex", gap: "8px" }}>
              <input
                className="input-modern"
                style={{ flex: 1 }}
                type="text"
                placeholder="例如: /Users/yiche/github"
                value={scanPath}
                onChange={(e) => setScanPath(e.target.value)}
              />
              <button 
                className="btn btn-primary" 
                onClick={handleScan}
                disabled={loading}
              >
                <FolderSearch size={16} />
                {loading ? "扫描中..." : "扫描"}
              </button>
            </div>
          </div>

          {discovered.length > 0 && (
            <div className="form-group">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <label>扫描结果 ({discovered.length} 个)</label>
                <button 
                  className="btn" 
                  style={{ padding: "4px 8px", fontSize: "11px" }}
                  onClick={handleToggleSelectAll}
                >
                  {selectedPaths.size === discovered.length ? "全不选" : "全选"}
                </button>
              </div>
              <div className="scan-results">
                {discovered.map((repo) => (
                  <div 
                    key={repo.path} 
                    className="scan-result-item"
                    onClick={() => handleToggleSelect(repo.path)}
                  >
                    <input 
                      type="checkbox" 
                      className="scan-checkbox"
                      checked={selectedPaths.has(repo.path)}
                      onChange={() => {}} // handled by div click
                    />
                    <div className="scan-info">
                      <span className="scan-name">{repo.name}</span>
                      <span className="scan-path">{repo.path}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button className="btn" onClick={onClose} disabled={loading}>
            取消
          </button>
          <button 
            className="btn btn-primary" 
            onClick={handleImport}
            disabled={loading || selectedPaths.size === 0}
          >
            <CheckCircle size={16} />
            导入已选 ({selectedPaths.size})
          </button>
        </div>
      </div>
    </div>
  );
};
