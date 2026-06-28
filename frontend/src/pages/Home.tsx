import React from 'react';
import { FileText, Search, BarChart2, PenTool, ArrowRight, Database, MessageSquare, Clock } from 'lucide-react';

interface HomeProps {
  onSelectAgent: (agentId: string) => void;
  files: any[];
  onSelectFile: (file: any) => void;
}

export const Home: React.FC<HomeProps> = ({ onSelectAgent, files, onSelectFile }) => {
  const agents = [
    {
      id: 'summarizer',
      name: 'Document Summarizer',
      desc: 'Extract key points, capture core themes, and generate structured executive summaries of SharePoint files.',
      icon: <FileText size={24} className="agent-icon-svg text-blue" />,
      color: '#0078d4',
      badge: 'Document Processor'
    },
    {
      id: 'q_and_a',
      name: 'Q&A Search Assistant',
      desc: 'Search for facts, ask specific questions, and query details directly from your active document database.',
      icon: <Search size={24} className="agent-icon-svg text-green" />,
      color: '#10b981',
      badge: 'Retrieval Engine'
    },
    {
      id: 'analyst',
      name: 'Data & Table Analyst',
      desc: 'Upload CSV or structured tables to run statistics, evaluate records, and compute analytics.',
      icon: <BarChart2 size={24} className="agent-icon-svg text-amber" />,
      color: '#f59e0b',
      badge: 'Data Scientist'
    },
    {
      id: 'draft_creator',
      name: 'Content Draft Creator',
      desc: 'Generate announcements, compose emails, draft technical logs, or outline briefs referencing specific files.',
      icon: <PenTool size={24} className="agent-icon-svg text-purple" />,
      color: '#8b5cf6',
      badge: 'Content Writer'
    },
    {
      id: 'trino_agent',
      name: 'Trino Data Explorer',
      desc: 'Query external database tables, extract storage statistics, and view audit logs using Trino SQL syntax.',
      icon: <Database size={24} className="agent-icon-svg text-teal" />,
      color: '#0d9488',
      badge: 'SQL Database'
    }
  ];

  return (
    <div className="home-container fade-in">
      {/* Welcome Section */}
      <header className="home-header">
        <div className="welcome-banner">
          <h1>Welcome to SharePoint AI Hub</h1>
          <p>Collaborate, query, and analyze your team documents seamlessly with specialized LangGraph agents.</p>
        </div>
      </header>

      {/* Stats row */}
      <div className="stats-row">
        <div className="stat-card">
          <div className="stat-icon"><Database size={20} /></div>
          <div className="stat-details">
            <span className="stat-value">{files.length}</span>
            <span className="stat-label">SharePoint Documents</span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon"><MessageSquare size={20} /></div>
          <div className="stat-details">
            <span className="stat-value">4</span>
            <span className="stat-label">Active Agents</span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon"><Clock size={20} /></div>
          <div className="stat-details">
            <span className="stat-value">Active</span>
            <span className="stat-label">LangGraph Engine</span>
          </div>
        </div>
      </div>

      {/* Agents Section */}
      <section className="section">
        <h2 className="section-title">Select an AI Agent</h2>
        <p className="section-subtitle">Choose a specialized agent to launch an interactive conversation session.</p>
        
        <div className="agents-grid">
          {agents.map((agent) => (
            <div key={agent.id} className="agent-card" onClick={() => onSelectAgent(agent.id)}>
              <div className="agent-card-header">
                <div className="agent-icon-wrapper" style={{ backgroundColor: `${agent.color}15`, color: agent.color }}>
                  {agent.icon}
                </div>
                <span className="agent-badge">{agent.badge}</span>
              </div>
              <h3 className="agent-name">{agent.name}</h3>
              <p className="agent-desc">{agent.desc}</p>
              <div className="agent-footer">
                <span className="agent-action-text" style={{ color: agent.color }}>
                  Start Conversation <ArrowRight size={14} />
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Recent files section */}
      <section className="section recent-section">
        <div className="recent-header">
          <h2 className="section-title">Recent Documents</h2>
        </div>
        
        {files.length === 0 ? (
          <div className="empty-recent">
            <p>No documents uploaded yet. Go to the Documents tab to add files.</p>
          </div>
        ) : (
          <div className="recent-list">
            {files.slice(0, 3).map((file) => (
              <div key={file.name} className="recent-file-item" onClick={() => onSelectFile(file)}>
                <div className="file-info-col">
                  <FileText className="file-icon" size={18} />
                  <div>
                    <span className="file-name">{file.name}</span>
                    <span className="file-meta">{(file.size / 1024).toFixed(1)} KB • {file.type}</span>
                  </div>
                </div>
                <button className="btn btn-secondary btn-sm-action">
                  Open File
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
