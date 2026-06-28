import React, { useRef, useState, useEffect } from 'react';
import { Upload, FileText, Trash2, Eye, MessageSquare, X, ShieldAlert } from 'lucide-react';

interface DocumentsProps {
  files: any[];
  onRefreshFiles: () => void;
  onSelectFileForChat: (filename: string) => void;
  selectedFile: any;
  setSelectedFile: (file: any) => void;
}

export const Documents: React.FC<DocumentsProps> = ({
  files,
  onRefreshFiles,
  onSelectFileForChat,
  selectedFile,
  setSelectedFile
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [fileContent, setFileContent] = useState<string | null>(null);
  const [loadingContent, setLoadingContent] = useState(false);

  // Fetch content when a file is selected
  useEffect(() => {
    if (selectedFile) {
      setLoadingContent(true);
      setFileContent(null);
      fetch(`http://localhost:8000/api/files/${selectedFile.name}`)
        .then((res) => {
          if (!res.ok) throw new Error('Failed to load file content');
          return res.json();
        })
        .then((data) => {
          setFileContent(data.content);
        })
        .catch((err) => {
          console.error(err);
          setFileContent('Error loading content. File might be binary or corrupted.');
        })
        .finally(() => {
          setLoadingContent(false);
        });
    } else {
      setFileContent(null);
    }
  }, [selectedFile]);

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    setUploading(true);
    const formData = new FormData();
    formData.append('file', fileList[0]);

    try {
      const response = await fetch('http://localhost:8000/api/files/upload', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        throw new Error('Upload failed');
      }

      onRefreshFiles();
    } catch (error) {
      alert('Error uploading file. Please ensure the backend is running.');
      console.error(error);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteFile = async (filename: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm(`Are you sure you want to delete "${filename}"?`)) return;

    try {
      const response = await fetch(`http://localhost:8000/api/files/${filename}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        if (selectedFile && selectedFile.name === filename) {
          setSelectedFile(null);
        }
        onRefreshFiles();
      } else {
        alert('Could not delete file.');
      }
    } catch (error) {
      console.error(error);
    }
  };

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const formatSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  return (
    <div className="documents-container fade-in">
      <div className="documents-main">
        {/* Document Header */}
        <div className="doc-header">
          <div>
            <h1>Documents</h1>
            <p className="doc-subtitle">SharePoint Document Library • Shared files for agent context retrieval</p>
          </div>
          <div>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              style={{ display: 'none' }}
            />
            <button
              onClick={handleUploadClick}
              disabled={uploading}
              className="btn btn-primary"
            >
              <Upload size={16} />
              {uploading ? 'Uploading...' : 'Upload File'}
            </button>
          </div>
        </div>

        {/* File Table */}
        {files.length === 0 ? (
          <div className="empty-files-state">
            <ShieldAlert size={48} className="text-muted" />
            <h3>No Files Available</h3>
            <p>Upload files (TXT, CSV, MD) to connect them as context for your AI Agents.</p>
            <button onClick={handleUploadClick} className="btn btn-secondary mt-3">
              Browse Files
            </button>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="doc-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Modified</th>
                  <th>Modified By</th>
                  <th>File Size</th>
                  <th>Type</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {files.map((file) => {
                  const isSelected = selectedFile && selectedFile.name === file.name;
                  return (
                    <tr
                      key={file.name}
                      onClick={() => setSelectedFile(file)}
                      className={isSelected ? 'selected-row' : ''}
                    >
                      <td className="file-name-cell">
                        <FileText className="row-file-icon" size={18} />
                        <span>{file.name}</span>
                      </td>
                      <td>{formatDate(file.modified)}</td>
                      <td>{file.modifiedBy}</td>
                      <td>{formatSize(file.size)}</td>
                      <td>
                        <span className={`file-badge badge-${file.type.toLowerCase()}`}>
                          {file.type}
                        </span>
                      </td>
                      <td className="actions-cell">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedFile(file);
                          }}
                          className="action-icon-btn"
                          title="Preview File"
                        >
                          <Eye size={16} />
                        </button>
                        <button
                          onClick={() => onSelectFileForChat(file.name)}
                          className="action-icon-btn text-blue"
                          title="Chat with Agent"
                        >
                          <MessageSquare size={16} />
                        </button>
                        <button
                          onClick={(e) => handleDeleteFile(file.name, e)}
                          className="action-icon-btn text-danger"
                          title="Delete File"
                        >
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* File Preview Panel */}
      {selectedFile && (
        <aside className="preview-panel">
          <div className="preview-header">
            <div className="preview-title-block">
              <FileText size={20} className="text-blue" />
              <h3>{selectedFile.name}</h3>
            </div>
            <button onClick={() => setSelectedFile(null)} className="close-btn">
              <X size={18} />
            </button>
          </div>

          <div className="preview-metadata">
            <div className="meta-item">
              <span className="meta-label">Type:</span>
              <span className="meta-value">{selectedFile.type}</span>
            </div>
            <div className="meta-item">
              <span className="meta-label">Size:</span>
              <span className="meta-value">{formatSize(selectedFile.size)}</span>
            </div>
            <div className="meta-item">
              <span className="meta-label">Modified:</span>
              <span className="meta-value">{formatDate(selectedFile.modified)}</span>
            </div>
          </div>

          <div className="preview-body">
            <h4>Content Preview</h4>
            {loadingContent ? (
              <div className="preview-loader">Loading content...</div>
            ) : (
              <pre className="preview-content">
                {fileContent || 'Empty document.'}
              </pre>
            )}
          </div>

          <div className="preview-actions">
            <button
              onClick={() => onSelectFileForChat(selectedFile.name)}
              className="btn btn-primary w-full"
            >
              <MessageSquare size={16} />
              Open Agent Chat with File
            </button>
          </div>
        </aside>
      )}
    </div>
  );
};
