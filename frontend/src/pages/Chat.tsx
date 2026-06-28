import React, { useState, useRef, useEffect } from 'react';
import { Send, FileText, Bot, User, CheckSquare, Square, RefreshCw, Paperclip, HelpCircle } from 'lucide-react';

interface ChatProps {
  files: any[];
  initialAgentId?: string;
  initialSelectedFiles?: string[];
}

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

export const Chat: React.FC<ChatProps> = ({ files, initialAgentId = 'summarizer', initialSelectedFiles = [] }) => {
  const [activeAgent, setActiveAgent] = useState<string>(initialAgentId);
  const [selectedFileNames, setSelectedFileNames] = useState<string[]>(initialSelectedFiles);
  const [messages, setMessages] = useState<Record<string, Message[]>>({
    summarizer: [
      { role: 'assistant', content: 'Hello! I am your SharePoint Document Summarizer. Select one or more files in the right panel or using the attachment option, then ask me to generate summaries or extract key action items.' }
    ],
    q_and_a: [
      { role: 'assistant', content: 'Hi there! I am the Q&A Search Assistant. Ask me any question, and I will search your SharePoint database for answers with accurate content referencing.' }
    ],
    analyst: [
      { role: 'assistant', content: 'Greetings! I am the SharePoint Data Analyst. I specialize in analyzing structured tables and CSV files. Attach a datasheet and ask me for mathematical audits, stats, or analysis.' }
    ],
    draft_creator: [
      { role: 'assistant', content: 'Hello! I am the Content Draft Creator. Need an email newsletter, update log, or summary memo? Let me know the target details, and I will draft it based on your SharePoint documents.' }
    ],
    trino_agent: [
      { role: 'assistant', content: 'Hello! I am your Trino Data Explorer. Ask me to query database tables, analyze document access logs, or print workspace statistics. You can type SQL commands like SELECT * FROM document_audit_logs or ask in plain English!' }
    ]
  });
  const [inputValue, setInputValue] = useState('');
  const [sending, setSending] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll chat to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, activeAgent]);

  // Sync initialSelectedFiles from prop (useful when navigating from Document Library click)
  useEffect(() => {
    if (initialSelectedFiles && initialSelectedFiles.length > 0) {
      setSelectedFileNames(initialSelectedFiles);
    }
  }, [initialSelectedFiles]);

  // Sync initialAgentId from prop (useful when navigating from Homepage click)
  useEffect(() => {
    if (initialAgentId) {
      setActiveAgent(initialAgentId);
    }
  }, [initialAgentId]);

  const activeMessages = messages[activeAgent] || [];

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || sending) return;

    const userText = inputValue;
    setInputValue('');
    setSending(true);

    // Append user message immediately
    const userMessage: Message = { role: 'user', content: userText };
    const updatedHistory = [...activeMessages, userMessage];
    
    setMessages(prev => ({
      ...prev,
      [activeAgent]: updatedHistory
    }));

    try {
      const response = await fetch('http://localhost:8000/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: updatedHistory,
          agent_type: activeAgent,
          selected_files: selectedFileNames
        })
      });

      if (!response.ok) {
        throw new Error('API Error');
      }

      const data = await response.json();
      const assistantMessage: Message = { role: 'assistant', content: data.response };

      setMessages(prev => ({
        ...prev,
        [activeAgent]: [...updatedHistory, assistantMessage]
      }));

    } catch (error) {
      console.error(error);
      setMessages(prev => ({
        ...prev,
        [activeAgent]: [
          ...updatedHistory,
          { role: 'assistant', content: '⚠️ **Communication Error**: Failed to get response from agent. Please make sure the Python FastAPI backend is running on `http://127.0.0.1:8000`.' }
        ]
      }));
    } finally {
      setSending(false);
    }
  };

  const toggleFileSelection = (filename: string) => {
    setSelectedFileNames(prev =>
      prev.includes(filename)
        ? prev.filter(f => f !== filename)
        : [...prev, filename]
    );
  };

  const handleResetChat = () => {
    if (!confirm('Are you sure you want to clear this conversation history?')) return;
    
    const defaults: Record<string, string> = {
      summarizer: 'Hello! I am your SharePoint Document Summarizer. Select one or more files in the right panel or using the attachment option, then ask me to generate summaries or extract key action items.',
      q_and_a: 'Hi there! I am the Q&A Search Assistant. Ask me any question, and I will search your SharePoint database for answers with accurate content referencing.',
      analyst: 'Greetings! I am the SharePoint Data Analyst. I specialize in analyzing structured tables and CSV files. Attach a datasheet and ask me for mathematical audits, stats, or analysis.',
      draft_creator: 'Hello! I am the Content Draft Creator. Need an email newsletter, update log, or summary memo? Let me know the target details, and I will draft it based on your SharePoint documents.',
      trino_agent: 'Hello! I am your Trino Data Explorer. Ask me to query database tables, analyze document access logs, or print workspace statistics. You can type SQL commands like SELECT * FROM document_audit_logs or ask in plain English!'
    };

    setMessages(prev => ({
      ...prev,
      [activeAgent]: [{ role: 'assistant', content: defaults[activeAgent] }]
    }));
  };

  const agentsMeta: Record<string, { title: string; subtitle: string; color: string; promptGuide: string }> = {
    summarizer: {
      title: 'Document Summarizer',
      subtitle: 'Structured details, bullet points, key takeaways',
      color: '#0078d4',
      promptGuide: 'Try asking:\n• "Provide a high-level summary of this document."\n• "What are the 3 main action items listed?"\n• "Summarize resource allocations."'
    },
    q_and_a: {
      title: 'Q&A Search Assistant',
      subtitle: 'Fact-finding, direct queries, search citations',
      color: '#10b981',
      promptGuide: 'Try asking:\n• "What is the target date for deploying backend?"\n• "How many FTEs are on engineering?"\n• "Show me guidelines for uploading files."'
    },
    analyst: {
      title: 'Data & Table Analyst',
      subtitle: 'Stats, CSV evaluation, growth calculation',
      color: '#f59e0b',
      promptGuide: 'Try asking:\n• "Show sales and growth percentages for Q1 vs Q2."\n• "Which product line had the highest growth?"\n• "Perform statistical math on Cloud Subscriptions."'
    },
    draft_creator: {
      title: 'Content Draft Creator',
      subtitle: 'Email newsletters, memo layouts, meeting logs',
      color: '#8b5cf6',
      promptGuide: 'Try asking:\n• "Draft an email newsletter sharing this Q3 plan."\n• "Compose a team message reminding them of SharePoint rules."\n• "Create a status update memo."'
    },
    trino_agent: {
      title: 'Trino Data Explorer',
      subtitle: 'SQL catalog runner, audit log inspector, storage stats',
      color: '#0d9488',
      promptGuide: 'Try asking:\n• "SELECT * FROM document_audit_logs LIMIT 5"\n• "Show me storage statistics by department."\n• "Find audit history for jane.doe@company.com"'
    }
  };

  const currentMeta = agentsMeta[activeAgent] || agentsMeta.summarizer;

  return (
    <div className="chat-container fade-in">
      {/* Left panel: Conversation */}
      <div className="chat-main">
        {/* Chat Header */}
        <header className="chat-header">
          <div className="agent-selector-wrapper">
            <select
              value={activeAgent}
              onChange={(e) => setActiveAgent(e.target.value)}
              className="agent-dropdown"
              style={{ borderLeft: `4px solid ${currentMeta.color}` }}
            >
              <option value="summarizer">📄 Document Summarizer</option>
              <option value="q_and_a">🔍 Q&A Search Assistant</option>
              <option value="analyst">📊 Data & Table Analyst</option>
              <option value="draft_creator">✍️ Content Draft Creator</option>
              <option value="trino_agent">🦤 Trino Data Explorer</option>
            </select>
            <p className="agent-status-label">{currentMeta.subtitle}</p>
          </div>
          <button onClick={handleResetChat} className="btn btn-secondary btn-sm" title="Reset History">
            <RefreshCw size={14} />
            Reset Chat
          </button>
        </header>

        {/* Message Thread */}
        <div className="chat-messages">
          {activeMessages.map((msg, index) => {
            const isUser = msg.role === 'user';
            return (
              <div key={index} className={`message-wrapper ${isUser ? 'user-wrapper' : 'agent-wrapper'}`}>
                <div className="message-avatar" style={{ backgroundColor: isUser ? '#f1f5f9' : `${currentMeta.color}15`, color: isUser ? '#64748b' : currentMeta.color }}>
                  {isUser ? <User size={16} /> : <Bot size={16} />}
                </div>
                <div className={`message-bubble ${isUser ? 'user-bubble' : 'agent-bubble'}`}>
                  {/* Basic markdown style parsing for rendering bold text and lists cleanly */}
                  <span className="message-content-text">
                    {msg.content.split('\n').map((line, lIdx) => {
                      // Format bold text
                      let content: React.ReactNode = line;
                      if (line.includes('**')) {
                        const parts = line.split('**');
                        content = parts.map((part, pIdx) => pIdx % 2 === 1 ? <strong key={pIdx}>{part}</strong> : part);
                      }
                      
                      // Format lists or headers
                      if (line.startsWith('### ')) {
                        return <h4 key={lIdx} style={{ margin: '12px 0 6px 0', color: '#0f172a' }}>{line.replace('### ', '')}</h4>;
                      } else if (line.startsWith('## ')) {
                        return <h3 key={lIdx} style={{ margin: '14px 0 8px 0', color: '#0f172a' }}>{line.replace('## ', '')}</h3>;
                      } else if (line.startsWith('* ') || line.startsWith('- ')) {
                        return <li key={lIdx} style={{ marginLeft: '16px', listStyleType: 'disc' }}>{content}</li>;
                      }
                      
                      return <p key={lIdx} style={{ margin: '4px 0' }}>{content}</p>;
                    })}
                  </span>
                </div>
              </div>
            );
          })}
          {sending && (
            <div className="message-wrapper agent-wrapper">
              <div className="message-avatar" style={{ backgroundColor: `${currentMeta.color}15`, color: currentMeta.color }}>
                <Bot size={16} />
              </div>
              <div className="message-bubble agent-bubble loading-bubble">
                <span className="dot"></span>
                <span className="dot"></span>
                <span className="dot"></span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Selected files indicator in message bar */}
        {selectedFileNames.length > 0 && (
          <div className="active-pill-bar">
            <span className="pill-label">Referenced context:</span>
            {selectedFileNames.map(fName => (
              <span key={fName} className="file-pill">
                <FileText size={12} />
                {fName}
                <button className="remove-pill-btn" onClick={() => toggleFileSelection(fName)}>×</button>
              </span>
            ))}
          </div>
        )}

        {/* Input Bar */}
        <form onSubmit={handleSend} className="chat-input-form">
          <div className="chat-input-container">
            <button
              type="button"
              className={`attach-btn ${showAttachMenu ? 'active' : ''}`}
              onClick={() => setShowAttachMenu(!showAttachMenu)}
              title="Attach SharePoint Files"
            >
              <Paperclip size={18} />
            </button>

            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder={`Ask the ${currentMeta.title}...`}
              className="chat-text-input"
              disabled={sending}
            />

            <button type="submit" className="send-btn" disabled={!inputValue.trim() || sending}>
              <Send size={18} />
            </button>
          </div>

          {/* Attachment Quick Select Menu */}
          {showAttachMenu && (
            <div className="attachment-dropdown-menu">
              <div className="dropdown-header">
                <h4>SharePoint Documents</h4>
                <button type="button" onClick={() => setShowAttachMenu(false)}>✕</button>
              </div>
              <div className="dropdown-items">
                {files.length === 0 ? (
                  <p className="no-files-msg">No files in SharePoint. Upload files in Documents tab.</p>
                ) : (
                  files.map((file) => {
                    const isSelected = selectedFileNames.includes(file.name);
                    return (
                      <div
                        key={file.name}
                        onClick={() => toggleFileSelection(file.name)}
                        className={`dropdown-file-item ${isSelected ? 'selected' : ''}`}
                      >
                        {isSelected ? <CheckSquare size={16} className="text-blue" /> : <Square size={16} />}
                        <span className="dropdown-file-name">{file.name}</span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </form>
      </div>

      {/* Right panel: Information & References */}
      <aside className="chat-sidebar">
        <div className="agent-profile-section" style={{ borderTop: `4px solid ${currentMeta.color}` }}>
          <h3>About Agent</h3>
          <div className="agent-profile-detail">
            <div className="agent-avatar" style={{ backgroundColor: `${currentMeta.color}15`, color: currentMeta.color }}>
              <Bot size={24} />
            </div>
            <div>
              <h4>{currentMeta.title}</h4>
              <p>LangGraph Workflow Node</p>
            </div>
          </div>
          <div className="prompt-guide-box">
            <h5 className="guide-title"><HelpCircle size={14} /> Quick Guide</h5>
            <pre className="guide-content">{currentMeta.promptGuide}</pre>
          </div>
        </div>

        <div className="reference-documents-section">
          <h3>SharePoint Context</h3>
          <p className="section-meta">Select files below to load their text content into the Agent's system context.</p>

          <div className="context-file-list">
            {files.length === 0 ? (
              <p className="empty-files-text">No documents in workspace library.</p>
            ) : (
              files.map((file) => {
                const isSelected = selectedFileNames.includes(file.name);
                return (
                  <div
                    key={file.name}
                    onClick={() => toggleFileSelection(file.name)}
                    className={`context-file-card ${isSelected ? 'selected' : ''}`}
                  >
                    <div className="checkbox-col">
                      {isSelected ? (
                        <div className="custom-check checked" style={{ backgroundColor: currentMeta.color }} />
                      ) : (
                        <div className="custom-check" />
                      )}
                    </div>
                    <div className="file-info-col">
                      <FileText size={16} />
                      <span className="name">{file.name}</span>
                      <span className="size">{(file.size / 1024).toFixed(1)} KB</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </aside>
    </div>
  );
};
