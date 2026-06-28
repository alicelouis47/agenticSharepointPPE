import { useState, useEffect } from 'react';
import { LayoutDashboard, FolderClosed, MessageSquare, Bot } from 'lucide-react';
import { Home } from './pages/Home';
import { Documents } from './pages/Documents';
import { Chat } from './pages/Chat';
import './App.css';

function App() {
  const [currentPage, setCurrentPage] = useState<'home' | 'documents' | 'chat'>('home');
  const [files, setFiles] = useState<any[]>([]);
  const [selectedAgentId, setSelectedAgentId] = useState<string>('summarizer');
  const [selectedChatFiles, setSelectedChatFiles] = useState<string[]>([]);
  const [selectedPreviewFile, setSelectedPreviewFile] = useState<any | null>(null);
  const [backendStatus, setBackendStatus] = useState<'online' | 'offline'>('offline');

  // Load files from backend
  const fetchFiles = async () => {
    try {
      const response = await fetch('http://localhost:8000/api/files');
      if (response.ok) {
        const data = await response.json();
        setFiles(data);
        setBackendStatus('online');
      } else {
        setBackendStatus('offline');
      }
    } catch (err) {
      console.error('Failed to fetch files from backend:', err);
      setBackendStatus('offline');
    }
  };

  useEffect(() => {
    fetchFiles();
    // Setup polling every 5 seconds to sync directory changes and check backend health
    const interval = setInterval(fetchFiles, 5000);
    return () => clearInterval(interval);
  }, []);

  // Quick navigation helpers
  const handleSelectAgentFromHome = (agentId: string) => {
    setSelectedAgentId(agentId);
    setCurrentPage('chat');
  };

  const handleSelectFileForChat = (filename: string) => {
    setSelectedChatFiles([filename]);
    setCurrentPage('chat');
  };

  const handleSelectFileForPreview = (file: any) => {
    setSelectedPreviewFile(file);
    setCurrentPage('documents');
  };

  return (
    <div className="app-container">
      {/* Sidebar navigation */}
      <aside className="app-sidebar">
        <div className="sidebar-logo">
          <Bot className="logo-icon" size={24} color="#0078d4" />
          <span className="logo-text">SharePoint AI Hub</span>
        </div>

        <nav className="sidebar-menu">
          <button
            onClick={() => setCurrentPage('home')}
            className={`menu-item ${currentPage === 'home' ? 'active' : ''}`}
          >
            <LayoutDashboard size={18} />
            <span>Dashboard</span>
          </button>

          <button
            onClick={() => setCurrentPage('documents')}
            className={`menu-item ${currentPage === 'documents' ? 'active' : ''}`}
          >
            <FolderClosed size={18} />
            <span>Documents</span>
          </button>

          <button
            onClick={() => setCurrentPage('chat')}
            className={`menu-item ${currentPage === 'chat' ? 'active' : ''}`}
          >
            <MessageSquare size={18} />
            <span>AI Chat</span>
          </button>
        </nav>

        <div className="sidebar-footer">
          <span className={`connection-dot ${backendStatus === 'offline' ? 'offline' : ''}`} />
          <span>
            {backendStatus === 'online' ? 'LangGraph Engine Connected' : 'Engine Offline (Mock Mode)'}
          </span>
        </div>
      </aside>

      {/* Main Content Pane */}
      <main className="app-content">
        {currentPage === 'home' && (
          <Home
            onSelectAgent={handleSelectAgentFromHome}
            files={files}
            onSelectFile={handleSelectFileForPreview}
          />
        )}

        {currentPage === 'documents' && (
          <Documents
            files={files}
            onRefreshFiles={fetchFiles}
            onSelectFileForChat={handleSelectFileForChat}
            selectedFile={selectedPreviewFile}
            setSelectedFile={setSelectedPreviewFile}
          />
        )}

        {currentPage === 'chat' && (
          <Chat
            files={files}
            initialAgentId={selectedAgentId}
            initialSelectedFiles={selectedChatFiles}
          />
        )}
      </main>
    </div>
  );
}

export default App;
