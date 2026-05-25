'use client';

import { useState, useEffect } from 'react';

export default function ResilientGuard() {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<{ role: string; content: string; metrics?: any }[]>([]);
  const [loading, setLoading] = useState(false);
  const [chaosMode, setChaosMode] = useState(false);
  const [stats, setStats] = useState({
    primaryHealthy: true,
    fallbackActive: false,
    costSaved: 0
  });

  const COST_GPT4 = 30 / 1000000; // $30 per 1M tokens
  const COST_SECONDARY = 0.50 / 1000000; // $0.50 per 1M tokens
  const TOKENS_PER_MSG = 1000; // Estimated tokens per message

  useEffect(() => {
    const fetchChaos = async () => {
      try {
        const res = await fetch('/api/chaos');
        const data = await res.json();
        setChaosMode(data.enabled);
      } catch (e) {
        console.error("Failed to fetch chaos status", e);
      }
    };
    fetchChaos();
  }, []);

  const toggleChaos = async () => {
    const nextValue = !chaosMode;
    try {
      await fetch('/api/chaos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: nextValue }),
      });
      setChaosMode(nextValue);
    } catch (e) {
      console.error("Failed to toggle chaos", e);
    }
  };

  const sendMessage = async () => {
    if (!input.trim()) return;

    const userMessage = { role: 'user', content: input };
    setMessages((prev) => [...prev, userMessage]);
    setLoading(true);
    setInput('');

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: input }),
      });

      const data = await response.json();
      
      const isFallback = data.model_used !== 'gpt-4';
      if (isFallback) {
        setStats(prev => ({
          ...prev,
          primaryHealthy: false,
          fallbackActive: true,
          costSaved: prev.costSaved + (COST_GPT4 - COST_SECONDARY) * TOKENS_PER_MSG
        }));
      } else {
        setStats(prev => ({ ...prev, primaryHealthy: true, fallbackActive: false }));
      }

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: data.response,
          metrics: {
            model: data.model_used,
            retries: data.retries,
            latency: `${data.latency_ms.toFixed(2)}ms`,
            region: data.region,
            verification: data.verification,
          },
        },
      ]);
    } catch (error) {
      console.error('Failed to send message:', error);
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: 'Error: Failed to connect to ResilientGuard backend.' },
      ]);
      setStats(prev => ({ ...prev, primaryHealthy: false }));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center p-8 bg-gray-900 text-white font-sans">
      <div className="z-10 w-full max-w-6xl">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-4xl font-black tracking-tighter text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-emerald-400">
            RESILIENT GUARD
          </h1>
          <button 
            onClick={toggleChaos}
            className={`px-4 py-2 rounded-full text-xs font-bold uppercase tracking-widest transition-all ${
              chaosMode ? 'bg-red-500 text-white animate-pulse' : 'bg-gray-700 text-gray-400'
            }`}
          >
            {chaosMode ? 'Chaos Mode: ON' : 'Chaos Mode: OFF'}
          </button>
        </div>

        {/* Resilience Dashboard */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          <div className="bg-gray-800 border border-gray-700 p-6 rounded-2xl shadow-xl">
            <h3 className="text-gray-400 text-xs font-bold uppercase mb-2">Primary Model Status</h3>
            <div className="flex items-center gap-2">
              <div className={`w-3 h-3 rounded-full ${stats.primaryHealthy ? 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]' : 'bg-red-500'}`} />
              <span className="text-xl font-bold">{stats.primaryHealthy ? 'OPERATIONAL' : 'FAILING'}</span>
            </div>
          </div>
          <div className="bg-gray-800 border border-gray-700 p-6 rounded-2xl shadow-xl">
            <h3 className="text-gray-400 text-xs font-bold uppercase mb-2">Fallback System</h3>
            <div className="flex items-center gap-2">
              <div className={`w-3 h-3 rounded-full ${stats.fallbackActive ? 'bg-blue-500 animate-ping' : 'bg-gray-600'}`} />
              <span className="text-xl font-bold">{stats.fallbackActive ? 'ACTIVE' : 'STANDBY'}</span>
            </div>
          </div>
          <div className="bg-gray-800 border border-gray-700 p-6 rounded-2xl shadow-xl">
            <h3 className="text-gray-400 text-xs font-bold uppercase mb-2">Cost Saved (Total)</h3>
            <div className="text-2xl font-black text-emerald-400">
              ${stats.costSaved.toFixed(4)}
            </div>
          </div>
        </div>
        
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
          {/* Chat Interface */}
          <div className="lg:col-span-3">
            <div className="bg-gray-800 rounded-2xl p-6 h-[500px] overflow-y-auto mb-4 border border-gray-700 flex flex-col gap-4">
              {messages.length === 0 && (
                <div className="flex-1 flex items-center justify-center text-gray-500 italic">
                  Start a conversation to test resilience...
                </div>
              )}
              {messages.map((msg, i) => (
                <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[80%] p-4 rounded-2xl ${
                    msg.role === 'user' 
                      ? 'bg-blue-600 text-white rounded-br-none' 
                      : 'bg-gray-700 text-gray-100 rounded-bl-none border border-gray-600'
                  }`}>
                    {msg.content}
                    {msg.metrics && (
                      <div className="text-[10px] opacity-60 mt-2 flex flex-wrap gap-x-3 gap-y-1 font-mono uppercase tracking-tighter">
                        <span className="bg-gray-800 px-1 rounded">MODEL: {msg.metrics.model}</span>
                        <span className="bg-gray-800 px-1 rounded">RETRIES: {msg.metrics.retries}</span>
                        <span className="bg-gray-800 px-1 rounded">LATENCY: {msg.metrics.latency}</span>
                        <span className="bg-blue-900/50 text-blue-300 px-1 rounded border border-blue-500/30">REGION: {msg.metrics.region}</span>
                        <span className={`${msg.metrics.verification === 'PASSED' ? 'bg-emerald-900/50 text-emerald-300' : 'bg-red-900/50 text-red-300'} px-1 rounded border ${msg.metrics.verification === 'PASSED' ? 'border-emerald-500/30' : 'border-red-500/30'}`}>
                          VERIFY: {msg.metrics.verification}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {loading && <div className="text-blue-400 text-sm animate-pulse font-mono uppercase tracking-tighter">Running failover protocols...</div>}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
                className="flex-1 p-4 rounded-xl bg-gray-800 border border-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-white"
                placeholder="Simulate agent query..."
              />
              <button
                onClick={sendMessage}
                disabled={loading}
                className="px-8 py-4 bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400 rounded-xl font-black uppercase tracking-widest transition-all disabled:opacity-50"
              >
                Send
              </button>
            </div>
          </div>

          {/* Infrastructure Survival Visualizer */}
          <div className="lg:col-span-1">
            <div className="bg-gray-800 border border-gray-700 rounded-2xl p-6 h-full">
              <h3 className="text-gray-400 text-xs font-bold uppercase mb-4 tracking-widest">Infrastructure Survival</h3>
              <div className="space-y-6">
                <div className="relative h-48 flex items-end justify-around gap-2 bg-gray-900 rounded-lg p-2 overflow-hidden border border-gray-700">
                  <div className="absolute inset-0 opacity-10 pointer-events-none" style={{ backgroundImage: 'radial-gradient(#4b5563 1px, transparent 1px)', backgroundSize: '10px 10px' }} />
                  {[...Array(8)].map((_, i) => (
                    <div 
                      key={i} 
                      className={`w-full rounded-t-sm transition-all duration-500 ${stats.primaryHealthy ? 'bg-emerald-500' : 'bg-red-500 animate-bounce'}`} 
                      style={{ height: stats.primaryHealthy ? `${40 + Math.random() * 60}%` : `${10 + Math.random() * 20}%` }} 
                    />
                  ))}
                </div>
                <div className="space-y-2">
                  <div className="flex justify-between text-xs font-mono">
                    <span className="text-gray-500">SYSTEM_UPTIME</span>
                    <span className="text-emerald-400">99.998%</span>
                  </div>
                  <div className="flex justify-between text-xs font-mono">
                    <span className="text-gray-500">TRAFFIC_ROUTING</span>
                    <span className={stats.fallbackActive ? "text-blue-400" : "text-emerald-400"}>{stats.fallbackActive ? "CROSS-REGION" : "DIRECT"}</span>
                  </div>
                  <div className="flex justify-between text-xs font-mono">
                    <span className="text-gray-500">SELF_HEALING</span>
                    <span className="text-blue-400">ACTIVE (LOCAL_LLM)</span>
                  </div>
                  <div className="flex justify-between text-xs font-mono">
                    <span className="text-gray-500">PREDICTIVE_FAILOVER</span>
                    <span className="text-emerald-400">ENABLED</span>
                  </div>
                  <div className="flex justify-between text-xs font-mono">
                    <span className="text-gray-500">CHAOS_INJECTION</span>
                    <span className={chaosMode ? "text-red-400" : "text-gray-600"}>{chaosMode ? "ACTIVE" : "NONE"}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
